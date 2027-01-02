import RowSplitter from './rowSplitter.js';
import * as PartsRecorder from '../modules/parts.recorder.js';
import { DECISION, REASON } from '../../journal/decisions.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';

// TODO(table): Unsupported features planned later
// - cutting a group of rows joined by ROWSPAN between pages: the group
//   moves or is reduced as one block (see _collectCurrentTableSpanGroups);
//   a row with COLSPAN is cut as any other row
// - Inner scroll containers unwrapping; currently printed as-is
// - Externalize signpost texts/height to config (align with document headers/footers)

export default class Table extends RowSplitter {
  constructor({
    config,
    DOM,
    node,
    selector,
  }) {
    super({ config, DOM, node, selector, elementKind: 'table' });

    this._splitLabelHeightFromConfig = config.splitLabelHeight;

    // Table splitting constraints and constants
    this._initConstants();

    // ** sets current parameters to undefined
    this._resetCurrent();
  }

  /**
   * @param {Object} [options]
   * @param {number} [options.firstFullPageHeight] - the room the table gets on
   *   the next page if it moves there whole, under the elements that move with
   *   it (see _currentFullPartHeight in rowSplitter.js). A whole page by default.
   * @param {number} [options.tailBelow] - the bottom edges of the parents
   *   below the table, when it is their last child (see getSplitChildren).
   *   Its last part keeps room for them, as for its bottom frame.
   */
  // * Called through split or splitWithPauses (see rowSplitter.js).
  *_splitSteps(_table, _pageBottom, _fullPageHeight, _root, computedStyle, { firstFullPageHeight, tailBelow = 0 } = {}) {
    // * Paginate a <table> into print-sized parts.
    // * - Clones caption/thead/colgroup into each non-final part; keeps tfoot only in the final part.
    // * - Adds continuation signposts above/below parts per configuration.
    // * - Returns an array of part wrappers with the original table as the last entry;
    // *   returns [] when the table fits without splitting.
    this._setCurrent(_table, _pageBottom, _fullPageHeight, _root);
    this._currentFirstFullPageHeight = Number.isFinite(firstFullPageHeight)
      ? Math.min(_fullPageHeight, firstFullPageHeight)
      : _fullPageHeight;
    this._currentTailBelow = Math.max(0, tailBelow || 0);
    const splits = yield* this._splitCurrentTable();
    this._resetCurrent();
    return splits;
  }

  // ===== Init / Reset / Constants =====

  _initConstants() {
    // Table splitting constraints

    // TODO(config): move signpost text/height to external config
    // * From config:
    // - if null is set - the element is not created in createSignpost().
    this._signpostHeight = parseFloat(this._splitLabelHeightFromConfig) || 0;
    // * Signposts are drawn at the height reserved for them in the split
    // * budget (_signpostHeight). The rows and the room of a part are
    // * measured exactly, so a part and its signposts fit on the page without
    // * extra room. A part that comes out taller in the page layout than in
    // * the split, for example when its text wraps differently with other
    // * fonts, is drawn smaller in pages.js, and its bottom signpost stays
    // * under it (_fitTablePartAboveBottomSignpost).
    // * The drawn height may be set lower than the reserved one, to leave
    // * a part a few pixels for such differences, for example
    // * _signpostHeight - Math.min(4, _signpostHeight / 4).
    this._signpostDrawnHeight = this._signpostHeight;

    // TODO(table): consider moving `_minPartLines` to paragraph/general splitting policy
    this._minPartLines = 2; // Minimum lines required for a row part

  }

  _resetCurrent() {
    // ** The split state shared with Grid: the table (_currentElement), its
    // ** rows (_currentRows), the window of the current part
    // ** (see _resetSplitState in rowSplitter.js).
    // 🤖 _currentRows is the working array of rows (tbody + trailing tfoot)
    // that the split mutates when slices are produced.
    this._resetSplitState();
    // ** current Table parameters passed from outside
    this._currentFirstPageBottom = undefined;
    this._currentFullPageHeight = undefined;
    this._currentRoot = undefined;
    // ** current Table parameters calculated during preparation
    this._currentTableEntries = undefined;
    // 🤖 Snapshot of created parts recorded for diagnostics and DevTools (moved with the table instance).
    this._currentTableRecordedParts = undefined;
    this._currentTableFirstPartContentBottom = undefined;
    this._currentFirstFullPageHeight = undefined;
    this._currentTableTfootHeight = undefined;
    this._currentTableFrameBottom = undefined;
    // * The bottom edges of the parents below the table (see _splitSteps).
    this._currentTailBelow = undefined;
    // * The row each piece of a cut row comes from (see _startPartAtPieceOfCutRow).
    this._currentPieceSources = undefined;
    // * The space under the THEAD of the parts that start with a piece of
    // * a cut row, for each cut row (see _getHeadSpacerOfRow).
    this._currentHeadSpacers = undefined;
    // * Rows already tried to be cut or reduced to keep the TFOOT with them
    // * (see _keepTfootWithLastRow): each row is tried once.
    this._currentTableTfootCheckedRows = undefined;
    // * Rows reduced to the room the TFOOT leaves (step 4 of _keepTfootWithLastRow).
    this._currentTableTfootScaledRows = undefined;
    // * Rows before the TFOOT that do not fit and cannot be cut, already
    // * tried to be reduced on their page (see _reduceRowBeforeTfootHere).
    this._currentTableTfootReduceHereTriedRows = undefined;
    // * The TFOOT leaves no useful room for a row: the last part of the table
    // * is reduced as a whole after the split (see _startTfootAccident).
    this._currentTableTfootAccident = undefined;
    // * The first rows of the parts that are reduced as a whole, as one block,
    // * after the split (see _fitBlockParts).
    this._currentTableBlockParts = undefined;
    // * The top of the table on its first page, for the room of the first part.
    this._currentTableTopOnFirstPage = undefined;
    // * Rows that are joined by a cell with ROWSPAN, mapped to the first row
    // * of their group (see _collectCurrentTableSpanGroups).
    this._currentTableSpanGroupStarts = undefined;
    // ** current per-run caches
    this._currentRowShellCache = undefined;

    // ** analysis flags (guards) — set by _analyzeCurrentTableStructure()
    // Whether any row contains ROWSPAN>1; triggers conservative fallback (no slicing for that row)
    this._currentTableHasRowspan = undefined;
    // Whether any row contains COLSPAN>1; handled within-row slicing but warn to monitor results
    this._currentTableHasColspan = undefined;
    // Whether the number of TD/TH per row varies; indicates non-uniform row structure
    this._currentTableInconsistentCells = undefined;
    // Whether getTableEntries() detected unexpected children in <table>
    this._currentTableHasUnexpectedChildren = undefined;
  }

  _setCurrent(_table, _pageBottom, _fullPageHeight, _root) {
    // 🤖 Pin the current table context and provision per-run caches so downstream helpers read a consistent geometry snapshot.
    this._currentElement = _table;
    this._currentFirstPageBottom = _pageBottom;
    this._currentFullPageHeight = _fullPageHeight;
    this._currentRoot = _root;
    this._currentRowShellCache = new WeakMap();
  }

  // ===== Preparation =====

  _prepareCurrentTableForSplitting() {
    // * Prepare table
    this._lockCurrentTableWidths();
    this._collectCurrentTableEntries();
    this._updateCurrentTableDistributedRows();
    this._labelCurrentTableRows();
    this._rememberPlaces(this._currentTableEntries.rows);
    this._currentTableRecordedParts = PartsRecorder.createEntries({ owner: this._currentElement, currentRows: this._currentRows });
    if (this._currentTableEntries) {
      this._currentTableEntries.recordedParts = this._currentTableRecordedParts;
    }
    // FIXME: the journal of decisions (see journal/decisionJournal.js) is to
    // replace this property; it is kept until the telemetry is done, as
    // external code may read it.
    this._currentElement.__html2pdf4docRecordedParts = this._currentTableRecordedParts; // Expose for DevTools and external diagnostics
    // Run structural guards (non-fatal): detect spans/inconsistencies and log.
    // TODO(table): consider early fallback (no split + scaling) on irregular tables.
    this._analyzeCurrentTableStructure();
    this._collectCurrentTableSpanGroups();
    this._collectCurrentTableMetrics();
  }

  _lockCurrentTableWidths() {
    // * Keep table widths stable before measuring/splitting
    this._node.lockTableWidths(this._currentElement);
  }

  // ===== Journal of decisions =====

  _labelCurrentTableRows() {
    // * The labels: "row-N" for the N-th row of the TBODY, "row-N/K" for
    // * the K-th piece of a cut row, "tfoot" for the TFOOT.
    // * Rows get labels from the source table, before anything is cut, so
    // * that the journals of two builds name the same rows the same way,
    // * whatever their index in the list of rows is at the moment.
    this._currentRowLabels = new WeakMap();
    this._currentTableEntries.rows.forEach((row, index) => {
      this._currentRowLabels.set(row, `row-${index + 1}`);
    });
    if (this._currentTableEntries.tfoot) {
      this._currentRowLabels.set(this._currentTableEntries.tfoot, 'tfoot');
    }
  }

  _recordTableLaidOut(splitStartRowIndexes) {
    this._record(DECISION.elementLaidOut, {
      values: { parts: splitStartRowIndexes.length + 1, movedWhole: Boolean(this._currentMovedWhole) },
    });
  }

  // ===== Split Flow =====

  /**
   * The split of the current table.
   *
   * 1) Prepare the table: collect and label its rows, find the groups of
   *    ROWSPAN, measure what a part takes besides its rows.
   * 2) Walk the rows and choose the row where each part starts. Rows may
   *    be cut on the way; their pieces take their place in the list.
   * 3) Build the parts.
   *
   * The original table is the first part: it keeps the rows up to the first
   * start, so that whatever already refers to it (for example, as the
   * element that starts a page) still does. Each next part is a new table
   * with copies of the COLGROUP, CAPTION and THEAD, and the rows from its
   * start up to the next one. The last part gets the TFOOT itself.
   *
   * Returns the elements that make up the parts, in the order of the
   * document: the tables of the parts with the elements around them on
   * their pages,
   *   [first table, ?bottom signpost,
   *    forced page break, ?top signpost, table, ?bottom signpost, ...]
   * The last part has no bottom signpost. Returns [] when the table is not
   * split.
   */
  *_splitCurrentTable() {
    // TODO test more complex tables

    this._prepareCurrentTableForSplitting();
    // * A row set taller than the room of a part gets a lower set height
    // * (see _fitSetHeightsToParts in rowSplitter.js).
    this._fitSetHeightsToParts();

    // * A group of rows joined by ROWSPAN is not cut (see
    // * _collectCurrentTableSpanGroups); a row with COLSPAN is cut as usual.

    this._debug._ && console.group('%c📊 _splitCurrentTable()', 'color:green; background:#eee; padding:3px',
      '\n•', this._currentTableFirstPartContentBottom, '(1st bottom)',
      '\n•', this._currentFullPartHeight, '(full part height)',
      {
        table: this._currentElement,
        rows: [...this._currentRows],
        rowCount: this._currentRows.length,
        entries: this._currentTableEntries,
        root: this._currentRoot,
      },
    );

    const splitStartRowIndexes = yield* this._resolveCurrentTableDistributedRowsInPlace();
    this._debug._ && console.log('📊 updated table rows',
      {
        rows_new: [...this._currentRows],
        rowCount_new: this._currentRows.length,
        splitStartRowIndexes
      }
    );

    // * After a TFOOT accident the last part is reduced as one block
    // * (see _startTfootAccident).
    if (this._currentTableTfootAccident) {
      this._currentTableBlockParts.add(splitStartRowIndexes.at(-1) ?? 0);
    }

    if (!splitStartRowIndexes.length) {
      if (this._currentTableBlockParts.size) {
        // * The whole table is one part, reduced as one block.
        this.logGroupEnd(`[_splitCurrentTable]: there are no splits, the table is reduced as one block`);
        const parts = this._fitBlockParts({
          parts: [this._currentElement],
          partTables: [this._currentElement],
          splitStartRowIndexes,
        });
        this._recordTableLaidOut(splitStartRowIndexes);
        return parts;
      }
      this.logGroupEnd(`[_splitCurrentTable]: there are no splits (!splitStartRowIndexes.length)`);
      this._recordTableLaidOut(splitStartRowIndexes);
      return []
    }

    let tableSlices = this._createTableSlices({
      splitPoints: splitStartRowIndexes,
      table: this._currentElement,
      tableEntries: this._currentTableEntries,
    });
    // * The tables of the parts, in order, before the signposts are added.
    const partTables = [this._currentElement, ...tableSlices];

    // * The table goes on across a cut, so the tables of the parts are open
    // * there: no border and no padding on the cut side, as the rows and
    // * cells that are cut (see markSliceCutsInRows). The window of a part is
    // * measured on the original table with its borders (see
    // * _collectCurrentTableMetrics), so a part may end a little higher on
    // * its page than the window allows: by the border and padding of the
    // * table at the cut, often 1px.
    this._node.markSliceCuts([this._currentElement, ...tableSlices], { clean: true });
    this._keepRowNumbersInTableParts(partTables, splitStartRowIndexes);

    // * Each part after the first one starts a new page, with its signposts
    // * when they are on. The bottom signpost of the first part, the
    // * original table, ends the first page.
    tableSlices = this._signpostHeight
      ? [this._createBottomSignpost(), ...this._putEachPartOnNewPage(this._addSignpostsToParts(tableSlices))]
      : this._putEachPartOnNewPage(tableSlices);


    // * The parts after the first one go right after the original table,
    // * which keeps the rows of the first part.
    this._DOM.insertAfter(this._currentElement, ...tableSlices);

    this._debug._ && console.log('tableSlices', tableSlices);
    this._debug._ && console.log('[table.split] recordedParts', this._currentTableRecordedParts?.parts); // also exposed via table.__html2pdf4docRecordedParts

    this.logGroupEnd(`[_splitCurrentTable]`);

    const parts = this._currentTableBlockParts.size
      ? this._fitBlockParts({
        parts: [this._currentElement, ...tableSlices],
        partTables,
        splitStartRowIndexes,
      })
      : [this._currentElement, ...tableSlices];
    this._recordTableLaidOut(splitStartRowIndexes);
    return parts;
  }

  *_resolveCurrentTableDistributedRowsInPlace() { // ** this._currentRows may be mutated.
    // * Collect row indexes where new table parts should start after splitting.
    let splitStartRowIndexes = [];
    this._currentSplitStarts = splitStartRowIndexes;
    this._currentMovedWhole = false;
    this._currentTableTfootCheckedRows = new Set();
    this._currentTableTfootScaledRows = new Set();
    this._currentTableTfootReduceHereTriedRows = new Set();
    this._currentTableTfootAccident = false;
    this._currentTableBlockParts = new Set();
    this._setCurrentTableFirstSplitBottom(splitStartRowIndexes);

    // * Walk through table rows to find where to split.
    for (let index = 0; index < this._currentRows.length; index++) {
      // * _evaluateAndResolveRow() may roll back index to re-check newly inserted rows after splitting.
      index = this._evaluateAndResolveRow(index, splitStartRowIndexes);
      // * A pause may come here (see splitWithPauses in rowSplitter.js).
      yield;
    };

    this.strictAssert(
      // 🚨 No 0 indexes. First split cannot start from 0.
      splitStartRowIndexes.every(i => Number.isInteger(i) && i > 0 && i <= this._currentRows.length),
      'splitStartRowIndexes contains invalid indexes'
    );
    this.strictAssert(
      // 🚨 Strictly increasing, no duplicates.
      splitStartRowIndexes.every((val, i, arr) => i === 0 || val > arr[i - 1]),
      'splitStartRowIndexes must be strictly ascending and without duplicates'
    );
    this.strictAssert(
      // 🚨 Last split must not consume 100% of the table, original must keep rows.
      splitStartRowIndexes.at(-1) !== this._currentRows.length,
      'Last split index should not equal rows.length, or the original table will be empty.'
    );

    return splitStartRowIndexes;
  }

  _evaluateAndResolveRow(rowIndex, splitStartRowIndexes) {
    // * Measures one row in the window of the current part and decides:
    // * the row fits; or it fits in the last part, which has no bottom
    // * signpost; or the TFOOT is kept with the last row; or the row is
    // * cut, moved or reduced.
    // * May add part starts (splitStartRowIndexes), replace the row with
    // * its pieces and move the window. Returns the index to continue from:
    // * one less when the row must be measured again in a new window.

    // * Keep the original parameters for logging.
    const origRowIndex = rowIndex;
    const origRowCount = this._currentRows.length;
    this._debug._ && console.groupCollapsed(`🔲 %c Check the Row # ${origRowIndex} (from ${origRowCount})`, '',);

    // * A piece of a cut row starts a part of its own, and it is checked
    // * in the window of that part.
    this._startPartAtPieceOfCutRow(rowIndex, splitStartRowIndexes);

    // Stage 1: measure the row against the window of the current part.
    // * The window ends above the bottom frame of the table when this row
    // * ends the table (see _getExtraBottomRoomOfRow).
    const evaluation = this._node.paginationBuildRowEvaluationContext({
      rows: this._currentRows,
      rowIndex,
      table: this._currentElement,
      splitBottom: this._currentSplitBottom + this._getExtraBottomRoomOfRow(rowIndex),
    });

    if (!evaluation?.row) {
      console.warn('[table.split] Missing row during evaluation.', { rowIndex });
      this.logGroupEnd(`Row # ${origRowIndex} (from ${origRowCount}) is checked`);
      return rowIndex;
    }

    this._checkRowProgress(evaluation);

    if (this._debug._) {
      const fitsCurrentWindow = evaluation.fitsCurrentWindow;
      const logColor = fitsCurrentWindow ? 'green' : 'orange';
      const logOps = fitsCurrentWindow ? '<=' : '>';
      console.log(
        `%c📐 does row fit? %c ${fitsCurrentWindow} %c :: ${evaluation.rowBottom} ${logOps} ${this._currentSplitBottom} %c(Δ=${evaluation.delta})`,
        '',
        `font-weight:bold;color:${logColor};`,
        '',
        `color:${logColor};`
      );
    }

    this._debug._ && console.info({
      row: evaluation.row,
      rows: [...this._currentRows],
    });

    // Stage 2: the row fits in the window, nothing to do.
    if (evaluation.fitsCurrentWindow) {
      this._record(DECISION.rowFits, {
        row: evaluation.row,
        values: { rowBottom: evaluation.rowBottom, splitBottom: this._currentSplitBottom },
      });
      this._debug._ && console.log(`%c ✓ Row # ${rowIndex}: PASS`, 'color:green');
      this.logGroupEnd(`Row # ${origRowIndex} (from ${origRowCount}) is checked`);
      return rowIndex;
    }

    // Stage 3: the room the last part gets back, as it has no bottom signpost.
    // * Only the bottom signpost is given back: the TFOOT is not reserved in
    // * the window of a part (see _collectCurrentTableMetrics), it is the last
    // * row of the list and takes its own room.
    // * The last part also ends the table, so it draws the bottom frame:
    // * the room it gets back is the signpost less what stands below the
    // * last row (see _getEndBelowRows).
    const extraCapacity = this._node.calculateFinalPartReclaimedHeight({
      signpostHeight: this._signpostHeight,
    }) - this._getEndBelowRows();

    // Stage 4: the last row fits in the room the missing bottom signpost
    // gives back. It stays whole in this part, which becomes the last one.
    // * The row before the TFOOT ends in the last part too, and gets what the
    // * signpost gives back above the TFOOT (see _getLastPartExtraForRow),
    // * the same room the plan of its cut gives it.
    if (this._node.paginationRowFitsLastPart({
      evaluation,
      lastPartExtra: this._getLastPartExtraForRow(evaluation, extraCapacity),
      splitBottom: this._currentSplitBottom,
    })) {
      // FIXME: rowBottom is already measured in the evaluation helper; reuse stored geometry instead of recalculating.
      this._record(DECISION.lastRowFitsWithoutBottomSignpost, {
        row: evaluation.row,
        values: { rowBottom: evaluation.rowBottom, splitBottom: this._currentSplitBottom, extraCapacity },
      });
      this._debug._ && console.log('🫟 last-row-fits-without-bottom-signpost: skip split');
      this.logGroupEnd(`Row # ${origRowIndex} (from ${origRowCount}) is checked`);
      return rowIndex;
    }

    // * The TFOOT does not fit under the last rows. It must not start a part
    // * alone, apart from the rows it sums up. The room for the TFOOT is not
    // * reserved in every part (see _collectCurrentTableMetrics), so this is
    // * where it is kept with the rows (see _keepTfootWithLastRow).
    const isTfoot = this._DOM.getElementTagName(evaluation.row) === 'TFOOT';
    const lastRowIndex = rowIndex - 1;
    if (isTfoot && lastRowIndex >= 0) {
      const updatedIndex = this._keepTfootWithLastRow({
        tfootEvaluation: evaluation,
        lastRowIndex,
        splitStartRowIndexes,
        extraCapacity,
      });
      this.logGroupEnd(`Row # ${origRowIndex} (from ${origRowCount}) is checked`);
      return updatedIndex;
    }

    // * The row does not fit in the current window: it is cut, moved or
    // * reduced (see _resolveOverflowingRow).
    const updatedIndex = this._resolveOverflowingRow({
      evaluation,
      splitStartRowIndexes,
      extraCapacity,
    });

    this.logGroupEnd(`Row # ${origRowIndex} (from ${origRowCount}) is checked`);
    return updatedIndex;
  }

  // ===== Row Split Internals =====

  // ===== TFOOT with the last row =====

  _keepTfootWithLastRow({ tfootEvaluation, lastRowIndex, splitStartRowIndexes, extraCapacity }) {
    // * The TFOOT does not fit under the last row of the current part.
    // * The TFOOT sums up the rows above it, so it is kept with the last row,
    // * as a heading is kept with the block after it in the main flow of the
    // * page. The ways to do it go from the smallest change of the content
    // * to the largest:
    // * 1. Cut the last row: its last lines go to the next part with the TFOOT
    // *    (see _cutLastRowForTfoot).
    // * 2. Reduce the block the row ends with, such as an image, as far as the
    // *    rules for media allow, so that the TFOOT fits under the row on this
    // *    page (see _reduceLastRowForTfoot).
    // * 3. Move the row to a new page, where the TFOOT goes with it.
    // * 4. On a new page the row has the most room it can get. If the row and
    // *    the TFOOT still do not fit, the content of the row is reduced to the
    // *    room the TFOOT leaves, whatever it is: there is no better place for
    // *    it. The same is done in the main flow with a block that must keep
    // *    its size, when it is already in its best window.
    // *    Steps 3 and 4 are done together (see _moveLastRowForTfoot).
    // * 5. Accident: the TFOOT is so tall that it leaves no useful room for
    // *    a row even on a new page (see _isTfootAccident). The last row and
    // *    the TFOOT take a page of their own, and that last part of the table
    // *    is reduced as a whole to fit the page (see _fitBlockParts).
    // *    The user is warned: this is a strange layout.
    // * Each way is tried once per row, so the loop over the rows always ends.
    // * Returns the index to continue the loop from.
    const rows = this._currentRows;
    const lastRow = rows[lastRowIndex];

    if (this._currentTableTfootAccident) {
      // * The last part is already planned as one block that is reduced
      // * after the split: the TFOOT stays in it.
      return lastRowIndex + 1;
    }

    const table = this._currentElement;
    const rowTop = this._node.getTop(lastRow, table);
    const rowBottom = this._node.getBottom(lastRow, table);
    // * The TFOOT and everything between it and the last row.
    const tfootSpan = tfootEvaluation.rowBottom - rowBottom;
    // * The room for rows in the last part of the table when it starts a new
    // * page. The last part has no bottom signpost (extraCapacity).
    const newPartRoom = this._currentPageFullPartHeight + extraCapacity;
    // * The room the last row has on this page if the TFOOT stays under it.
    // * Things are reduced to the very edge of the page, so the room is not
    // * rounded: the rows, the TFOOT and the window are measured exactly, with
    // * the shares of collapsed borders (see getTableRowShellHeights and
    // * _collectCurrentTableMetrics), and the row is reduced exactly to it.
    const roomWithTfoot = this._currentSplitBottom + extraCapacity - tfootSpan - rowTop;
    // * The row has its best window when it starts a part on a new page:
    // * moving it gives it no more room.
    // * When the table moves to a new page whole, the window of its first part
    // * has no room for a signpost above it (see
    // * _getExtraRoomOfPartThatMovesWhole), and the room of step 4 is measured
    // * in that window, after the move.
    // * If the row is in a ROWSPAN group, the whole group moves with it
    // * (see _registerPageStartAt), and the best window is the one where the
    // * group starts a part.
    const partStart = this._getPartStartOfRow(lastRowIndex, splitStartRowIndexes, 0);
    const unitStart = this._getSpanGroupStartIndex(lastRowIndex);
    const unitTop = unitStart === lastRowIndex ? rowTop : this._node.getTop(rows[unitStart], table);
    const isBestWindow = unitStart === partStart && (
      partStart > 0
      || this._currentMovedWhole
      || this._currentSplitBottom - unitTop >= this._currentPageFullPartHeight
    );

    const accidentReason = this._getTfootAccidentReason({ lastRow, tfootSpan, newPartRoom });
    const isAccident = Boolean(accidentReason);
    // * The values of the accident, for the journal (see _reportTfootAccident).
    const accidentValues = { tfootSpan, newPartRoom };
    // LEGACY(issue-with-record): the accident was written to the journal here,
    // where it is found, and to the console where it is started:
    // if (isAccident) {
    //   this._record(DECISION.tfootAccident, {
    //     row: lastRow,
    //     reason: accidentReason,
    //     level: 'warning',
    //     values: { tfootSpan, newPartRoom },
    //   });
    // }

    // * 1 and 2: the row is not moved, so they are tried first.
    // * In an accident, a cut helps when the row has other rows above it on
    // * its page: the smaller the piece of the row that goes with the TFOOT,
    // * the less the last part is reduced. When the row already starts a part
    // * on a new page, a cut would only leave a short piece alone on this page.
    // * Rows with ROWSPAN, rows of a ROWSPAN group, and no-break rows are not
    // * cut or reduced here, as in the rest of the split.
    const mayCut = !isAccident || !isBestWindow;
    const hasSpan = this._rowHasSpan(lastRow) || this._isRowInSpanGroup(lastRow);
    // LEGACY(no-break-row): only the rows of ROWSPAN were kept from the cut.
    // if (!this._currentTableTfootCheckedRows.has(lastRow) && !hasSpan) {
    if (!this._currentTableTfootCheckedRows.has(lastRow) && !hasSpan && !this._isRowNoBreak(lastRow)) {
      this._currentTableTfootCheckedRows.add(lastRow);
      const cutIndex = mayCut
        ? this._cutLastRowForTfoot({ lastRow, lastRowIndex, rowTop, rowBottom, splitStartRowIndexes })
        : null;
      if (cutIndex !== null) {
        // * The piece of the row that goes with the TFOOT starts the last part.
        this._currentTableTfootAccident = isAccident;
        isAccident && this._reportTfootAccident({ reason: accidentReason, row: lastRow, values: accidentValues });
        return cutIndex;
      }
      if (!isAccident && this._reduceLastRowForTfoot({ lastRow, rowTop, roomWithTfoot })) {
        this._record(DECISION.lastRowReducedInPlaceForTfoot, {
          row: lastRow,
          reason: REASON.tfootDoesNotFitUnderLastRow,
          values: { roomWithTfoot },
        });
        // * Measure the reduced row and the TFOOT again.
        return lastRowIndex - 1;
      }
      if (!isAccident && !isBestWindow && this._reduceLastRowHereForTfoot({
        lastRow,
        lastRowIndex,
        rowTop,
        rowBottom,
        tfootSpan,
        extraCapacity,
        roomWithTfoot,
      })) {
        // * Measure the reduced row and the TFOOT again.
        return lastRowIndex - 1;
      }
    }

    if (isAccident) {
      return this._startTfootAccident({ lastRowIndex, isBestWindow, splitStartRowIndexes, reason: accidentReason, values: accidentValues });
    }

    // * 3 and 4.
    return this._moveLastRowForTfoot({
      lastRow,
      lastRowIndex,
      rowTop,
      rowBottom,
      tfootSpan,
      extraCapacity,
      roomWithTfoot,
      isBestWindow,
      splitStartRowIndexes,
    });
  }

  _reduceLastRowHereForTfoot({ lastRow, lastRowIndex, rowTop, rowBottom, tfootSpan, extraCapacity, roomWithTfoot }) {
    // * Step 2, when the row would be reduced in the new part anyway: the row
    // * and the TFOOT do not fit together even there (step 4). Then the row
    // * keeps its size in neither place, and the question is only where it
    // * loses less. When the room here is close to the room there (see
    // * _reduceAnywayHereMinRoomShare in node.js), the row is reduced here:
    // * the table does not leave this page almost empty for a row that is
    // * only a little larger on the next one.
    // * Returns true when the row is reduced.
    // * The room in the new part is counted as in step 4: the room of a part
    // * that starts a page, less the TFOOT, with the room of the bottom
    // * signpost given back. Row 0 starts the part of the table that moves
    // * whole (see _getRoomOfPartThatMovesWhole). It is exact, as
    // * roomWithTfoot is.
    const newPartRowRoom = (lastRowIndex === 0 ? this._getRoomOfPartThatMovesWhole() : this._currentPageFullPartHeight)
      + extraCapacity - tfootSpan;
    const rowHeight = rowBottom - rowTop;
    const isReducedThereToo = rowHeight > newPartRowRoom;
    const isRoomHereCloseEnough = roomWithTfoot >= newPartRowRoom * this._node._reduceAnywayHereMinRoomShare;
    if (!isReducedThereToo || !isRoomHereCloseEnough || !(roomWithTfoot > 0)) {
      return false;
    }
    this._debug._ && console.log('🦶 TFOOT does not fit: the last row would be reduced in the new part too, reduce it here', { roomWithTfoot, newPartRowRoom });
    const scaled = this._scaleProblematicCellsToHeight(lastRow, roomWithTfoot, this._getRowShellHeights(lastRow));
    if (!scaled) {
      return false;
    }
    this._record(DECISION.lastRowReducedInPlaceForTfoot, {
      row: lastRow,
      reason: REASON.rowIsReducedInNewPartToo,
      values: { roomWithTfoot, newPartRowRoom, rowHeight },
    });
    return true;
  }

  _moveLastRowForTfoot({
    lastRow,
    lastRowIndex,
    rowTop,
    rowBottom,
    tfootSpan,
    extraCapacity,
    roomWithTfoot,
    isBestWindow,
    splitStartRowIndexes,
  }) {
    // * Steps 3 and 4: the last row starts a part on a new page, where the
    // * TFOOT goes with it. If the row is not there yet, it moves; row 0
    // * starts the next page, so the table moves there whole.
    // * In the new part the row and the TFOOT must fit together. If they do
    // * not, the content of the row is reduced to the room the TFOOT leaves
    // * (_scaleProblematicCellsToHeight): the row cannot get more room.
    // * The room is measured in the new window, which is known after the move.
    // * The row is not measured again as a usual row: its window would keep
    // * room for a bottom signpost, but the last part has none, and a row
    // * that fits only with that room would move once more, without the TFOOT.
    // * The TFOOT is measured next, under the row.
    // * Returns the index to continue from.
    if (!isBestWindow) {
      this._record(DECISION.lastRowMovesWithTfoot, { row: lastRow, reason: REASON.tfootDoesNotFitUnderLastRow });
      this._debug._ && console.log('🦶 TFOOT does not fit: the last row moves to the next part with it');
      this._registerPageStartAt(lastRowIndex, splitStartRowIndexes, 'TFOOT moves to the next part with the last row');
    }
    // * The room is exact, as roomWithTfoot is.
    const room = isBestWindow
      ? roomWithTfoot
      : this._currentSplitBottom + extraCapacity - tfootSpan - rowTop;
    // * A row that has just moved may fit with the TFOOT as it is.
    // * A row that was already in its best window did not fit, as the TFOOT
    // * is here because it does not fit under it: it is reduced at once,
    // * so the same check cannot repeat.
    if (!isBestWindow && rowBottom - rowTop <= room) {
      return lastRowIndex;
    }
    if (this._currentTableTfootScaledRows.has(lastRow)) {
      // * The row is reduced, and the TFOOT still does not fit under it:
      // * its content could not be reduced enough. This is an accident too.
      // LEGACY(issue-with-record): this._record(DECISION.tfootAccident, { row: lastRow,
      //   reason: REASON.rowCannotBeReducedEnough, level: 'warning', values: { room } });
      return this._startTfootAccident({
        lastRowIndex,
        isBestWindow: true,
        splitStartRowIndexes,
        reason: REASON.rowCannotBeReducedEnough,
        values: { room },
      });
    }
    this._currentTableTfootScaledRows.add(lastRow);
    this._record(DECISION.lastRowReducedForTfoot, {
      row: lastRow,
      reason: REASON.rowAndTfootDoNotFitInNewPart,
      values: { room, rowHeight: rowBottom - rowTop },
    });
    this._debug._ && console.log('🦶 TFOOT does not fit: reduce the last row to the room the TFOOT leaves', { room });
    this._scaleProblematicCellsToHeight(lastRow, room, this._getRowShellHeights(lastRow));
    return lastRowIndex;
  }

  _getTfootAccidentReason({ lastRow, tfootSpan, newPartRoom }) {
    // * Whether the TFOOT leaves no useful room for a row even in a part on
    // * a new page (see _isTfootAccident), and why: the reason tells the user
    // * what to change.
    // * - The TFOOT alone takes the whole part: it is too tall in any case.
    // * - Otherwise the TFOOT and the smallest piece of the last row do not fit
    // *   together. This is the rule of the accident itself, so it says no more
    // *   than is known: the TFOOT may be tall, or the row may have a large
    // *   smallest piece, such as a cell with a set height, which is kept
    // *   (see docs/MEDIA_POLICY.md).
    // * Returns null when it is not an accident.
    if (tfootSpan >= newPartRoom) {
      return REASON.tfootTallerThanPart;
    }
    if (this._isTfootAccident({ lastRow, tfootSpan, newPartRoom })) {
      return REASON.tfootAndRowPieceDoNotFit;
    }
    return null;
  }

  _isTfootAccident({ lastRow, tfootSpan, newPartRoom }) {
    // * An accident is a TFOOT that leaves no useful room for a row even in
    // * a part on a new page: less than a row with the minimal number of
    // * lines of a part (_minPartLines). A row reduced into less room would
    // * not be readable. This includes a TFOOT taller than the page.
    // * The threshold may be tuned later.
    const minRowHeight = this._getMinRowHeight(lastRow);
    return tfootSpan + minRowHeight > newPartRoom;
  }

  _cutLastRowForTfoot({ lastRow, lastRowIndex, rowTop, rowBottom, splitStartRowIndexes }) {
    // * Step 1: cut the last row so that the smallest piece the slicer allows
    // * goes to the next part with the TFOOT, and the page above stays full.
    // * The slicer is given a window 1px lower than the row: it cuts off the
    // * last lines, as few as its rules for a part allow.
    // * The cut is planned first (getSplitPointsPerCells), without changes:
    // * a plan that empties the first part or reduces a block to fit is not
    // * a cut, and such a row is left to the other steps.
    // * Returns the index to continue from, or null when the row is not cut.
    const rows = this._currentRows;
    const table = this._currentElement;
    const cutHeight = rowBottom - rowTop - 1;
    if (cutHeight < this._getMinRowHeight(lastRow)) {
      return null;
    }
    const cells = [...this._DOM.getChildren(lastRow)];
    const shells = this._getRowShellHeights(lastRow);
    const plan = this._node.getSplitPointsPerCells(cells, shells, { first: cutHeight, startsPart: this._currentFullPartHeight }, lastRow) || {};
    const hasCut = plan.splitPointsPerCell?.some(points => points?.length);
    if (plan.isFirstPartEmptyInAnyCell || plan.isFirstPartReduced || !hasCut) {
      return null;
    }
    this._record(DECISION.lastRowCutForTfoot, {
      row: lastRow,
      reason: REASON.tfootDoesNotFitUnderLastRow,
      values: { cutHeight },
    });
    this._debug._ && console.log('🦶 TFOOT does not fit: cut the last row, its last piece goes with the TFOOT');
    const cutEvaluation = this._node.paginationBuildRowEvaluationContext({
      rows,
      rowIndex: lastRowIndex,
      table,
      splitBottom: rowTop + cutHeight,
    });
    // * The row is cut where it stands, for the TFOOT: the rows above it stay,
    // * and the rule of the no-hanging rows is not asked here (it could
    // * reduce a block, which this step does not allow).
    return this._resolveSplittableRow({ evaluation: cutEvaluation, splitStartRowIndexes, extraCapacity: 0, checkNoHanging: false });
  }

  _reduceLastRowForTfoot({ lastRow, rowTop, roomWithTfoot }) {
    // * Step 2: the row cannot be cut, because it ends with a block that cannot
    // * be split, such as an image. Reduce that block so that the TFOOT fits
    // * under the row on this page. The slicer plans the reduction for the room
    // * the row has with the TFOOT, and reduces the block only as far as the
    // * rules for media allow (see canReduceBlockIntoSpace).
    // * Returns true when the block is reduced.
    if (!(roomWithTfoot > 0)) {
      return false;
    }
    const cells = [...this._DOM.getChildren(lastRow)];
    const shells = this._getRowShellHeights(lastRow);
    const plan = this._node.getSplitPointsPerCells(cells, shells, { first: roomWithTfoot, startsPart: this._currentFullPartHeight }, lastRow) || {};
    const hasCut = plan.splitPointsPerCell?.some(points => points?.length);
    if (!plan.isFirstPartReduced || plan.isFirstPartEmptyInAnyCell || hasCut) {
      return false;
    }
    this._debug._ && console.log('🦶 TFOOT does not fit: reduce the end of the last row to keep the TFOOT under it');
    this._node.applyCellReductions(plan.reductions);
    return true;
  }

  _startTfootAccident({ lastRowIndex, isBestWindow, splitStartRowIndexes, reason, values = {} }) {
    // * Step 5, the accident: the last row and the TFOOT take a page of their
    // * own as one block. The row starts the last part, unless it already
    // * starts a part on a new page. If it is row 0, the table moves there whole.
    // * The TFOOT is then kept in this part whatever its height, and after the
    // * split the part is reduced as a whole to fit the page
    // * (see _fitBlockParts).
    // * Returns the index to continue from.
    // * The row is not measured again as a usual row (see _moveLastRowForTfoot).
    this._currentTableTfootAccident = true;
    this._reportTfootAccident({ reason, row: this._currentRows[lastRowIndex], values });
    if (!isBestWindow) {
      this._registerPageStartAt(lastRowIndex, splitStartRowIndexes, 'TFOOT accident: the last row and the TFOOT take a page of their own');
    }
    return lastRowIndex;
  }

  _reportTfootAccident({ reason, row, values }) {
    // * The accident is a problem of the layout: the user gets it as a layout
    // * issue, and the journal as a warning about the last row, with the
    // * reason and the values (see _reportIssue).
    // * The message says why the TFOOT does not fit with the last row (see
    // * _getTfootAccidentReason), so that the user knows what to change.
    const why = {
      [REASON.tfootTallerThanPart]: 'The footer of a table (TFOOT) is taller than a page, '
        + 'so it cannot stay on one page with the last rows of the table.',
      [REASON.tfootAndRowPieceDoNotFit]: 'The footer of a table (TFOOT) and the smallest piece '
        + 'of the last row do not fit on one page together.',
      [REASON.rowCannotBeReducedEnough]: 'The last row of a table cannot be reduced enough '
        + 'to keep the footer (TFOOT) under it on one page.',
    }[reason] || 'The footer of a table (TFOOT) cannot stay on one page with the last rows of the table.';
    this._reportIssue({
      kind: LAYOUT_ISSUE.tfootAccident,
      decision: DECISION.tfootAccident,
      message: `${why} `
        + 'We made the last part of the table smaller to fit on the page. Check out how it looks! '
        + 'It might make sense to fix this with styles, or to make the footer or the last row lower.',
      row,
      element: this._currentElement,
      reason,
      values,
    });
    // LEGACY(issue-with-record): the warning went to the console only:
    // console.warn(`[HTML2PDF4DOC] ${why} ` + 'We made the last part ...', this._currentElement);
  }
  // LEGACY(tfoot-accident-reason): one text for every accident.
  // '[HTML2PDF4DOC] The footer of a table (TFOOT) is so tall that it leaves no room for the rows on a page. '
  // + 'We made the last part of the table smaller to fit on the page. Check out how it looks! '
  // + 'It might make sense to fix this with styles or reduce the footer.',

  _fitBlockParts({ parts, partTables, splitStartRowIndexes }) {
    // * Some parts of the table are taller than their page and cannot be
    // * split further: the last part after a TFOOT accident (see
    // * _startTfootAccident), and a ROWSPAN group taller than a page (see
    // * _startSpanGroupBlock). Each of them is reduced as a whole, as one
    // * block, to the room it has on its page:
    // * - a part after another part has a signpost above it;
    // * - a part before another part has a signpost below it;
    // * - the first part gets the rest of the first page, or, when the table
    // *   moves to the next page whole, the room there (firstFullPageHeight).
    // * The parts must be in the document to be measured.
    // * parts: everything the split returns, partTables: the tables of the
    // * parts in order. Returns the parts with the reduced ones in place.
    const result = [...parts];
    const lastPartIndex = partTables.length - 1;
    this._currentTableBlockParts.forEach(startRowIndex => {
      const partIndex = startRowIndex === 0 ? 0 : splitStartRowIndexes.indexOf(startRowIndex) + 1;
      const table = partTables[partIndex];
      if (!table) return;
      const pageRoom = partIndex > 0
        ? this._currentFullPageHeight - this._signpostHeight
        : (this._currentMovedWhole
          ? this._currentFirstFullPageHeight
          : this._currentFirstPageBottom - this._currentTableTopOnFirstPage);
      const room = pageRoom - (partIndex < lastPartIndex ? this._signpostHeight : 0);
      // * The part is measured and reduced exactly (see
      // * fitElementWithinHeightExactly), so the room is not rounded.
      const scaler = this._node.fitElementWithinHeightExactly(table, room);
      if (!scaler) return;
      this._record(DECISION.partReducedAsBlock, {
        row: this._currentRows[startRowIndex],
        values: { room },
      });
      // * The reduced part is one block and must not be split again: inside it
      // * is the same table, and splitting it would make the same decision and
      // * wrap it again, without end. A table that is not split may not fit in
      // * the rest of the current page, and then it moves to the next page whole.
      this._node.markNoBreak(scaler);
      result[result.indexOf(table)] = scaler;
    });
    return result;
  }

  _getLastPartExtraForRow(evaluation, extraCapacity) {
    // * The room the end of a row has in the last part of the table more than
    // * the plan of its cut gives it (see planLastPartOfRow). The last
    // * part has no bottom signpost (extraCapacity). The last row of the list
    // * gets all of it. When the last row of the list is the TFOOT, the row
    // * before it ends in the last part too, but the TFOOT stands under it:
    // * the row gets what the signpost gives back above the TFOOT, if anything.
    // * Other rows end in parts that are not the last.
    if (evaluation.isLastRow) {
      return extraCapacity;
    }
    const rows = this._currentRows;
    const tfoot = rows[evaluation.rowIndex + 1];
    const isLastRowBeforeTfoot = evaluation.rowIndex + 1 === rows.length - 1
      && this._DOM.getElementTagName(tfoot) === 'TFOOT';
    if (!isLastRowBeforeTfoot) {
      return 0;
    }
    // * The TFOOT and everything between it and the row.
    const tfootSpan = this._node.getBottom(tfoot, this._currentElement) - evaluation.rowBottom;
    return Math.max(0, extraCapacity - tfootSpan);
  }

  _getRoomOfRowCut({ row, shells, firstPartHeight, startsPartHeight, fullPageHeight, lastPartExtra = 0 }) {
    // * The room of each piece of a cut row, for the slicer. The cut of the
    // * row (_cutCurrentTableRow) and the question whether the row starts in
    // * a window (_fitRowStart) take it from here, so that a reduction of
    // * a block that the question applies is the one the cut would plan.
    // * Each next piece starts a part with the space under the THEAD.
    const headSpacer = this._getHeadSpacerOfRow(row, shells);
    return {
      first: firstPartHeight,
      // * A part that starts with the whole row: its cells keep their top
      // * padding, which the slicer takes from the room of the first piece
      // * itself, so the part has no space under the THEAD.
      startsPart: startsPartHeight,
      goesOn: fullPageHeight - (headSpacer?.room || 0),
      // * The part where the last row ends is the last part: it has no
      // * signpost below it, and it draws the bottom frame of the table
      // * (lastPartExtra is the signpost less the frame). When the signpost
      // * is taller, the part has more room. When the frame is taller, or
      // * the signposts are off, it has less: the frame stands below the
      // * end of the row, as the bottom edge of a grid does.
      lastPartExtra: Math.max(0, lastPartExtra),
      endBelow: Math.max(0, -lastPartExtra),
      // LEGACY(part-edges): movedWholeExtra, the room of the top signpost
      // that a table moving whole does not have. It was given back only
      // in the check after the plan (dropLastCutIfRowEndFits), so the
      // first piece was planned for less room than its part has. It is
      // now in startsPartHeight.
    };
  }

  _cutCurrentTableRow({ row, rowIndex, firstPartHeight, startsPartHeight, fullPageHeight, lastPartExtra = 0 }) {
    // * Cuts the row into pieces: the shared code cuts its cells
    // * (see paginationCutRowCells), and each piece becomes a row of its own.
    // * Returns the new rows (empty when the row is not cut) and what the
    // * cut found about the first piece.
    const cells = [...this._DOM.getChildren(row)];
    if (!cells.length) {
      return { newRows: [], isFirstPartEmptyInAnyTD: false, needsScalingInFullPage: false };
    }
    const shells = this._getRowShellHeights(row);

    const cut = this._node.paginationCutRowCells({
      cells,
      shells,
      parentForSplit: row,
      room: this._getRoomOfRowCut({ row, shells, firstPartHeight, startsPartHeight, fullPageHeight, lastPartExtra }),
      debug: this._debug,
    });

    this._recordBlockReductions(row, cut.reductions);

    const newRows = this._assembleTableRowPieces({ row, rowIndex, cells, cellPieces: cut.cellPieces });

    // * A row that is not cut but whose first block the slicer reduced is
    // * measured again (see classifyRowSplitResult). It is marked as a slice,
    // * so that when it still does not fit, it is moved or reduced as a whole
    // * and not cut again: a new cut would plan the same reduction again.
    // * A row that is not cut and not reduced keeps no mark: on the next page
    // * it is a row like the others, and it may be cut there. A row that is
    // * cut is replaced by its pieces, which are marked on their own.
    !newRows.length && cut.isFirstPartReduced && this._node.markSlice(row);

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

  _assembleTableRowPieces({ row, rowIndex, cells, cellPieces }) {
    // * Each piece of the row is a clone of the TR, so that it keeps the
    // * borders, attributes and width limits of the row, with the pieces of
    // * the cells in it. A cell with fewer pieces than the others gets an
    // * empty copy of itself, so that every piece has all the columns.
    const pieces = [];
    const count = this._node.countRowPieces(cellPieces);
    for (let pieceIndex = 0; pieceIndex < count; pieceIndex++) {
      const rowWrapper = this._DOM.cloneNodeWrapper(row);
      // * Each slice is marked on its own: marks are kept outside the DOM,
      // * so the clone does not inherit the mark of the original row.
      // * The split loop must know that the row is already sliced:
      // * a slice that does not fit moves on or is scaled as a whole,
      // * and is never sliced again (its size was chosen for a full page).
      this._node.markSlice(rowWrapper);
      // Tag generated slices with source indices so DevTools trace origins.
      this._DOM.setAttribute(rowWrapper, `.splitted_row_${rowIndex}_part_${pieceIndex}`);
      cells.forEach((cell, cellIndex) => {
        this._DOM.insertAtEnd(rowWrapper, cellPieces[cellIndex][pieceIndex] || this._DOM.cloneNodeWrapper(cell));
      });
      pieces.push(rowWrapper);
    }
    return pieces;
  }

  _resolveOverflowingRow({ evaluation, splitStartRowIndexes, extraCapacity }) {
    // 🤖 Route an overflowing row through ROWSPAN fallback, fresh slicing, or already-sliced recovery while keeping paginator state in sync.
    // Row exceeds the current window: decide between conservative fallback, slicing, or scaling.
    const { row, rowIndex, tailWindowHeight } = evaluation;
    // * The most room the row can get (see _getFullRoomForRow).
    const fullPageHeight = this._getFullRoomForRow(rowIndex);

    // * A row of a ROWSPAN group is not cut either: its parts would not
    // * match the cell that spans it.
    if (this._rowHasSpan(row) || this._isRowInSpanGroup(row)) {
      // * The row moves to the next part, or, when it already has the most
      // * room it can get, its cells are reduced to that room.
      this._node.logRowWithRowspanFallback();
      const result = this._forwardOverflowFallback({
        rowIndex,
        row,
        availableRowHeight: tailWindowHeight,
        fullPageHeight,
        splitStartRowIndexes,
        reasonTail: 'Row with ROWSPAN — move to next page',
        reasonFull: 'Row with ROWSPAN — scaled TDs to full page',
        branch: 'rowspan',
      });
      if (this._debug._ && tailWindowHeight >= fullPageHeight) {
        console.warn('[table.fallback] ROWSPAN row required full-page scaling to fit.');
      }
      return result;
    }

    // * A no-break row is not cut either: the user asked to keep it whole.
    // * It moves to the next page as one block, and when it is taller than
    // * a page, its cells are reduced to fit there, as a no-break cell is
    // * (see _isRowNoBreak).
    if (this._isRowNoBreak(row)) {
      return this._forwardOverflowFallback({
        rowIndex,
        row,
        availableRowHeight: tailWindowHeight,
        fullPageHeight,
        splitStartRowIndexes,
        reasonTail: 'No-break row: move to next page',
        reasonFull: 'No-break row: scaled TDs to full page',
        branch: 'noBreak',
      });
    }

    // * The usual case: try to cut the row.
    if (!this._node.isSlice(row)) {
      return this._resolveSplittableRow({ evaluation, splitStartRowIndexes, extraCapacity });
    }

    // * A piece of a cut row that still does not fit is not cut again: its
    // * size was planned for its part. It moves, or its cells are reduced.
    this._node.logAlreadySlicedRowOverflow({ evaluation, fullPageHeight });
    return this._forwardOverflowFallback({
      rowIndex,
      row,
      availableRowHeight: tailWindowHeight,
      fullPageHeight,
      splitStartRowIndexes,
      reasonTail: `Slice doesn't fit tail — move to next page`,
      reasonFull: 'Scaled TD content to fit full page',
      branch: 'alreadySliced',
    });
  }

  _resolveSplittableRow({ evaluation, splitStartRowIndexes, extraCapacity, checkNoHanging = true }) {
    // * A row that can be cut: compute the room for its first piece, cut the
    // * row, then act on the result (see _applyRowSplitResult).
    const { rowIndex, row } = evaluation;

    this._debug._ && console.group(
      `%c 🔳 Try to split the ROW ${rowIndex} %c (from ${this._currentRows.length})`,
      'color:magenta;',
      '',
    );

    const fullPageHeight = this._currentFullPartHeight;
    const minMeaningfulRowSpace = this._getMinRowHeight(row);
    // * The window of the last row ends above the bottom frame of the table
    // * (see _getExtraBottomRoomOfRow). When the row is cut, its first piece
    // * ends the part at the cut, where the table is open and has no frame:
    // * the first piece has the window without it, as in a grid
    // * (firstPieceRoom). The frame stands below the last piece, and the
    // * slicer leaves room for it there (endBelow in _cutCurrentTableRow).
    const firstPieceRoom = evaluation.tailWindowHeight - this._getExtraBottomRoomOfRow(rowIndex);
    // * The room of a part that starts with the row, when the row is cut
    // * for a new page. Row 0 that starts a new page moves the table there
    // * whole, and its part has no signpost above it.
    const startsPartHeight = rowIndex === 0 ? this._getRoomOfPartThatMovesWhole() : fullPageHeight;
    // * When the room left on the page is less than the least piece of the
    // * row, the row goes to a new part, and its first piece is planned with
    // * the room of that part, as in a grid (see _getRoomOfPartStartingWithRow
    // * in grid.js).
    const budget = this._node.paginationCalculateRowSplitBudget({
      tailWindowHeight: firstPieceRoom,
      minMeaningfulRowSpace,
      fullPartHeight: startsPartHeight,
      debug: this._debug,
    });
    // LEGACY(part-edges): the first piece of row 0 in a table that moves
    // whole was planned with the room of a part with two signposts.
    // const budget = this._node.paginationCalculateRowSplitBudget({
    //   tailWindowHeight: firstPieceRoom,
    //   minMeaningfulRowSpace,
    //   fullPartHeight: fullPageHeight,
    //   debug: this._debug,
    // });

    this._debug._ && console.info({
      currRowTop: evaluation.rowTop,
      '• splitBottom': this._currentSplitBottom,
      '• is row sliced?': false,
      'remaining page space': evaluation.tailWindowHeight,
      'first part height': budget.firstPartHeight,
      'full part height': fullPageHeight,
    });

    // * The room of the cut below, also for the question whether the row
    // * starts in the window (see _fitRowStart).
    const lastPartExtra = this._getLastPartExtraForRow(evaluation, extraCapacity);

    // * A row that fits whole in a room smaller than its least piece stays
    // * there (see _fitRowWholeIntoSmallRoom): it is measured again.
    if (budget.insufficientRemainingWindow
      && this._fitRowWholeIntoSmallRoom(evaluation, { startsPartHeight, fullPageHeight, lastPartExtra })) {
      this.logGroupEnd(`🔳 Try to split the ROW ${rowIndex} (from ${this._currentRows.length})`);
      return rowIndex - 1;
    }

    // * A row after no-hanging rows is placed before any slicing
    // * (see _placeRowAfterNoHangingRows in rowSplitter.js).
    const placedIndex = checkNoHanging
      ? this._placeRowAfterNoHangingRows({
        evaluation,
        firstPieceRoom,
        splitStartRowIndexes,
        budget,
        rowRoom: { startsPartHeight, fullPageHeight, lastPartExtra },
        minRowSpace: minMeaningfulRowSpace,
      })
      : null;
    if (placedIndex != null) {
      this.logGroupEnd(`🔳 Try to split the ROW ${rowIndex} (from ${this._currentRows.length})`);
      return placedIndex;
    }

    // * The room of each piece of the row is the room of its part. The first
    // * piece ends at a cut, so it gets the window without the bottom frame
    // * of the table (firstPieceRoom above). The next pieces get the room of
    // * a part with both signposts. The piece where the last row ends is in
    // * the last part, which has no signpost below it and draws the bottom
    // * frame: when the signpost is taller, that piece has more room, and the
    // * slicer plans it with that room (planLastPartOfRow); when the frame
    // * is taller, it has less, and the slicer keeps room for the frame
    // * below the end of the row (endBelow, see _cutCurrentTableRow).
    const splitResult = this._cutCurrentTableRow({
      row,
      rowIndex,
      firstPartHeight: budget.firstPartHeight,
      startsPartHeight,
      fullPageHeight,
      lastPartExtra,
      // LEGACY(part-edges): movedWholeExtra: rowIndex === 0 ? this._getExtraRoomOfPartThatMovesWhole() : 0,
    });

    // * Shared post-processing: replace the row with its pieces
    // * (see _replaceRowWithPieces), place them, or fall back when the row
    // * is not cut.
    const updatedIndex = this._applyRowSplitResult({
      evaluation,
      splitResult,
      insufficientRemainingWindow: budget.insufficientRemainingWindow,
      splitStartRowIndexes,
      extraCapacity,
      reasonTail: 'Split failed — move row to next page',
      reasonFull: 'Scaled TDs to fit full-page',
    });

    this.logGroupEnd(`🔳 Try to split the ROW ${rowIndex} (from ${this._currentRows.length})`);
    return updatedIndex;
  }

  // ===== No-hanging rows =====

  // * The hooks of the no-hanging rows (see _placeRowAfterNoHangingRows in
  // * rowSplitter.js). A row of a table is a TR.
  _getCellsOfRow(row) {
    return [...this._DOM.getChildren(row)];
  }

  _getIssueElementOfRow(row) {
    return row;
  }

  _isRowNoHanging(row) {
    // * A TR is no-hanging when it is marked itself, or when any of its cells
    // * is. The structure of a table is fixed: a TR is always one row, and
    // * the CSS of the page cannot lay out its cells in another way. All the
    // * cells of a TR stand side by side, so for each of them the TR is the
    // * parent that stands above and below it on the page. The rule looks
    // * at the places of the blocks on the page, as the search of a page
    // * start does, not at the tree of the HTML. So a mark on any cell is
    // * a mark on the row.
    // * A grid is different: its CSS decides where the cells go, and a row
    // * is no-hanging only when all its cells are (see _isRowNoHanging in
    // * grid.js).
    return Boolean(row)
      && (this._node.isNoHanging(row)
        || this._getCellsOfRow(row).some(cell => this._node.isNoHanging(cell)));
  }

  _fitRowStart(evaluation, windowHeight, { minReductionRatio, isBestWindow, rowRoom, planOnly, wholeOnly } = {}) {
    // * Asks the slicer whether the first piece of the row fits in a window
    // * of the given height, without cutting the row, as _fitRowStart in
    // * grid.js does (see there for the details).
    // * When the row starts in the window, the planned reductions of its
    // * first piece are applied (see _applyFirstPieceReductions), and the row
    // * is then cut in the same window. The plan here takes the room of all
    // * the pieces from the same place as the cut (_getRoomOfRowCut, with
    // * rowRoom from _resolveSplittableRow), so that its first piece is the
    // * one the cut makes: the end of the first piece depends on the room of
    // * the last part when the row ends there.
    // * Returns { startsInWindow, fitsWhole }.
    const { row } = evaluation;
    const shells = this._getRowShellHeights(row);
    const { isFirstPartEmptyInAnyCell, isFirstPartReduced, reductions, splitPointsPerCell } = this._node.getSplitPointsPerCells(
      this._getCellsOfRow(row),
      shells,
      this._getRoomOfRowCut({ row, shells, firstPartHeight: windowHeight, ...rowRoom }),
      row,
      { minReductionRatio, isBestWindow },
    ) || {};
    // LEGACY(no-hanging-probe-room): only the rooms of the first piece and of
    // a part that starts with the row, so the blocks in the next pieces were
    // reduced for other rooms than the cut planned.
    // const startsPartHeight = evaluation.rowIndex === 0 ? this._getRoomOfPartThatMovesWhole() : this._currentFullPartHeight;
    // ... { first: windowHeight, startsPart: startsPartHeight } ...
    const startsInWindow = isFirstPartEmptyInAnyCell === false;
    // * With planOnly, only the answer is needed (see
    // * _rowStartsUnderMovedNoHangingRow): nothing is reduced.
    if (planOnly) {
      return { startsInWindow, fitsWhole: false };
    }
    // * With wholeOnly, the row is taken only when it fits in the window
    // * whole, with no cut (see _fitRowWholeIntoSmallRoom); otherwise
    // * nothing is reduced.
    const hasCut = Boolean(splitPointsPerCell?.some(points => points?.length));
    if (wholeOnly && (!startsInWindow || hasCut)) {
      return { startsInWindow: false, fitsWhole: false };
    }
    if (startsInWindow) {
      this._applyFirstPieceReductions(row, reductions);
      // LEGACY(probe-tail-reductions): all the planned reductions, also of the
      // blocks in the next pieces of the row:
      // this._node.applyCellReductions(reductions);
      // this._recordBlockReductions(row, reductions);
    }
    const fitsWhole = Boolean(isFirstPartReduced) && Boolean(this._node.paginationBuildRowEvaluationContext({
      rows: this._currentRows,
      rowIndex: evaluation.rowIndex,
      table: this._currentElement,
      splitBottom: this._currentSplitBottom,
    })?.fitsCurrentWindow);
    return {
      startsInWindow,
      fitsWhole,
    };
  }

  // ===== 📐 Metrics =====

  _collectCurrentTableEntries() {
    this._currentTableEntries = this._node.getTableEntries(this._currentElement);
  }

  _rowHasSpan(tr) {
    // Returns true if any TD/TH in this row has ROWSPAN > 1
    // Note: we intentionally ignore COLSPAN here — it's within a single row
    // and can be handled by the regular slicing logic.
    const cells = [...this._DOM.getChildren(tr)];
    for (const td of cells) {
      const tag = this._DOM.getElementTagName(td);
      if (tag !== 'TD' && tag !== 'TH') continue;
      const rs = parseInt(td.getAttribute('rowspan'));
      if (Number.isFinite(rs) && rs > 1) return true;
    }
    return false;
  }

  _collectCurrentTableSpanGroups() {
    // * A cell with ROWSPAN joins its row with the rows below it: the cell is
    // * drawn across all of them. A part of the table must not start inside
    // * such a group: the rows of the group in the next part would lose the
    // * cell, their own cells would move to its column, and the part would
    // * be wider than the table.
    // * Groups are found once, before the split, on the rows of the TBODY.
    // * A ROWSPAN ends at the end of its TBODY; ROWSPAN="0" spans to that end.
    // * Groups that overlap or touch are one group. A row with ROWSPAN that
    // * has no rows below it joins nothing.
    // * The rows of a group are not cut (see _isRowInSpanGroup), so they stay
    // * the same elements during the split.
    const rows = this._currentTableEntries?.rows || [];
    const groupStarts = new Map();
    const sectionEnd = (index) => {
      let end = index;
      while (end + 1 < rows.length && rows[end + 1].parentElement === rows[index].parentElement) end++;
      return end;
    };
    let index = 0;
    while (index < rows.length) {
      let groupEnd = index;
      for (let current = index; current <= groupEnd; current++) {
        const lastInSection = sectionEnd(current);
        for (const cell of this._DOM.getChildren(rows[current])) {
          const tag = this._DOM.getElementTagName(cell);
          if (tag !== 'TD' && tag !== 'TH') continue;
          const span = parseInt(cell.getAttribute('rowspan'));
          if (span === 0) {
            groupEnd = Math.max(groupEnd, lastInSection);
          } else if (span > 1) {
            groupEnd = Math.max(groupEnd, Math.min(current + span - 1, lastInSection));
          }
        }
      }
      if (groupEnd > index) {
        for (let member = index; member <= groupEnd; member++) {
          groupStarts.set(rows[member], rows[index]);
        }
      }
      index = groupEnd + 1;
    }
    this._currentTableSpanGroupStarts = groupStarts;
  }

  _isRowNoBreak(row) {
    // * A TR that the user does not allow to split (data-no-break-selectors).
    // * A TR is always one row of the table, so the mark is read on the TR
    // * itself. A row with a no-break cell is kept whole by the slicer: the
    // * cell is one block that it cannot cut (see isNotBreakable in
    // * getSplitChildren), so the row moves or is reduced with it.
    // * A grid row has no element of its own, and a mark on its cells works
    // * as for a table cell.
    // * The TFOOT is not a row of the body: it is not cut.
    return this._node.isNoBreak(row) || this._DOM.getElementTagName(row) === 'TFOOT';
  }

  _isRowInSpanGroup(row) {
    // * Whether the row is joined with other rows by a ROWSPAN
    // * (see _collectCurrentTableSpanGroups).
    return Boolean(this._currentTableSpanGroupStarts?.has(row));
  }

  _getSpanGroupStartIndex(index) {
    // * The index of the first row of the ROWSPAN group the row is in,
    // * or the index itself for a row that is not in a group.
    const rows = this._currentRows;
    const start = this._currentTableSpanGroupStarts?.get(rows[index]);
    if (!start) return index;
    const startIndex = rows.indexOf(start);
    return startIndex >= 0 ? startIndex : index;
  }

  _getSpanGroupEndIndex(index) {
    // * The index of the last row of the ROWSPAN group the row is in,
    // * or the index itself for a row that is not in a group.
    const rows = this._currentRows;
    const start = this._currentTableSpanGroupStarts?.get(rows[index]);
    if (!start) return index;
    let end = index;
    while (end + 1 < rows.length && this._currentTableSpanGroupStarts.get(rows[end + 1]) === start) end++;
    return end;
  }

  _startSpanGroupBlock({ index, partStart, splitStartRowIndexes }) {
    // * A ROWSPAN group starts the current part and is taller than the part:
    // * it cannot move to a part where it would have more room, and a cut
    // * inside it would break the cell that spans it. The group becomes
    // * a part of its own, and after the split this part is reduced as one
    // * block to fit its page (see _fitBlockParts). This is a strange layout,
    // * so the user is warned.
    // * The next part starts after the group. When only the TFOOT follows
    // * the group, the TFOOT stays in its part: the TFOOT must not start
    // * a part alone. Then the split window is moved to the end of the table,
    // * so that the rest of the rows count as placed.
    const rows = this._currentRows;
    const groupEnd = this._getSpanGroupEndIndex(index);
    const blockStart = Math.max(partStart, 0);
    if (this._currentTableBlockParts.has(blockStart)) return;
    this._currentTableBlockParts.add(blockStart);
    // LEGACY(issue-with-record): a record in the journal and a warning in the
    // console, each on its own (_warnSpanGroupBlock):
    // this._record(DECISION.spanGroupReducedAsBlock, { row: rows[blockStart],
    //   reason: REASON.spanGroupTallerThanPart, level: 'warning' });
    // this._warnSpanGroupBlock();
    this._reportIssue({
      kind: LAYOUT_ISSUE.spanGroupReducedAsBlock,
      decision: DECISION.spanGroupReducedAsBlock,
      message: 'A group of table rows joined by a cell with ROWSPAN is taller than a page. '
        + 'We made it smaller to fit on the page. Check out how it looks! '
        + 'It might make sense to fix this with styles or split the group.',
      row: rows[blockStart],
      reason: REASON.spanGroupTallerThanPart,
    });
    const next = groupEnd + 1;
    const isTableEnd = next >= rows.length
      || (next === rows.length - 1 && this._DOM.getElementTagName(rows[next]) === 'TFOOT');
    if (isTableEnd) {
      this._debug._ && console.log(`🔗 The ROWSPAN group from row # ${blockStart} ends the table: the last part is reduced as one block`);
      this._updateSplitBottom(this._node.getBottom(rows.at(-1), this._currentElement), 'ROWSPAN group ends the table: the rest is placed');
      return;
    }
    this._debug._ && console.log(`🔗 The ROWSPAN group from row # ${blockStart} is taller than a part: it is reduced as one block, the next part starts at row # ${next}`);
    this._startPartAt(next, splitStartRowIndexes, 'after a ROWSPAN group that is reduced as one block');
  }

  // LEGACY(issue-with-record): no longer called, see _startSpanGroupBlock.
  _warnSpanGroupBlock() {
    // TODO: record the reduced group in the journal of the split decisions.
    console.warn(
      '[HTML2PDF4DOC] A group of table rows joined by a cell with ROWSPAN is taller than a page. '
      + 'We made it smaller to fit on the page. Check out how it looks! '
      + 'It might make sense to fix this with styles or split the group.',
      this._currentElement,
    );
  }

  _collectCurrentTableMetrics() {
    // * What a part of the table takes besides its rows, measured exactly
    // * in the table itself:
    // * - above the rows (rowsTop): the caption, the top border of the table
    // *   (its share of a collapsed border), the THEAD and the border-spacing
    // *   above the first row: all of it is above the first row;
    // * - below the rows (rowsBottomShell): the border-spacing below the last
    // *   row and the bottom border of the table (its share), from the bottom
    // *   of the last row, or of the TFOOT, to the bottom of the table.
    // * Every part has the same of both: the caption and the THEAD are
    // * copied into each part. A caption at the bottom (caption-side) is
    // * below the rows, and counted there.
    // * Both are positions of the rows in the table, not heights of the
    // * caption, the THEAD or an empty copy of the table. Such heights are
    // * rounded to whole pixels, and with collapsed borders an empty copy
    // * holds both halves of the borders of the table, while the inner halves
    // * belong to the cells of the first and the last row (see
    // * getTableRowShellHeights).
    const table = this._currentElement;
    const rowsTop = this._node.getTop(this._currentRows[0], table) || 0;
    const rowsBottomShell = Math.max(0,
      (this._node.getBottom(table, table) - this._node.getBottom(this._currentRows.at(-1), table)) || 0);

    // * The frame of the table: its border and padding, above the rows and
    // * below them. A part of the table is open where it is cut (see
    // * markSliceCuts below): it has no border and no padding there. So the
    // * frame is drawn only where the table starts (the top of its first
    // * part) and where it ends (the bottom of its last part), and a part
    // * keeps room for it only there, as a grid part does (see _splitSteps
    // * in grid.js). What is above and below the rows besides the frame
    // * (the caption, the THEAD, the border-spacing) is in every part.
    // * The frame is measured as the parts get it: with the marks of a clean
    // * cut set on the table for a moment, the rows stand higher by the top
    // * frame, and the table ends closer to them by the bottom frame. So it
    // * does not matter how the frame is made: a border of the separate
    // * model, a share of a collapsed border, or a padding.
    // * A table that is laid out again, such as the first part of a table
    // * that moved to the next page, may already have these marks: they are
    // * kept, and only the marks set here are taken away.
    const hadCleanTopCut = this._node.hasMark(table, 'cleanTopCut');
    const hadCleanBottomCut = this._node.hasMark(table, 'cleanBottomCut');
    this._node.markCleanTopCut(table);
    this._node.markCleanBottomCut(table);
    const rowsTopAtCut = this._node.getTop(this._currentRows[0], table) || 0;
    const rowsBottomShellAtCut = Math.max(0,
      (this._node.getBottom(table, table) - this._node.getBottom(this._currentRows.at(-1), table)) || 0);
    hadCleanTopCut || this._node.clearMark(table, 'cleanTopCut');
    hadCleanBottomCut || this._node.clearMark(table, 'cleanBottomCut');
    const frameTop = Math.max(0, rowsTop - rowsTopAtCut);
    const frameBottom = Math.max(0, rowsBottomShell - rowsBottomShellAtCut);
    this._currentTableFrameBottom = frameBottom;

    // TODO: Top margin is excluded since it's reset on new pages now!
    const tableTop = this._node.getTopForPageStartCandidate(table, this._currentRoot);
    this._currentTableTopOnFirstPage = tableTop;

    this._currentTableTfootHeight = this._node.getHeight(this._currentTableEntries.tfoot) || 0;

    // * The rows of the first part stand in the table where they are, so
    // * only what is below them is taken from the room on the first page.
    // * The first part ends at a cut, where it has no bottom frame. If the
    // * whole table fits, its last row gets the room for the bottom frame
    // * back as the end of the table (see _getExtraBottomRoomOfRow).
    this._currentTableFirstPartContentBottom = this._currentFirstPageBottom
      - tableTop
      - (rowsBottomShell - frameBottom)
      - this._signpostHeight;
    // LEGACY(part-edges): the frame below the rows was kept in every part.
    // this._currentTableFirstPartContentBottom = this._currentFirstPageBottom
    //   - tableTop
    //   - rowsBottomShell
    //   - this._signpostHeight;

    // * The room for rows in a part that starts a page is the page less what
    // * the part has besides the rows. Every part has the caption and THEAD
    // * (copied into each part) and the borders of the table.
    // * The TFOOT is not reserved here: it is the last row of the list of rows
    // * (see _getDistributedRows) and takes its room as a row, in the last part only.
    // * A part after another part has a signpost above it ("table continued")
    // * and, unless it is the last, a signpost below it. Whether a part is
    // * the last is known only at the last row, so both are reserved, and
    // * the last row gets back the room of the bottom one
    // * (see calculateFinalPartReclaimedHeight in _evaluateAndResolveRow).
    // * The first part, the original table, has no signpost above it. When it
    // * moves to the next page whole, it still keeps room for two: before the
    // * table has a part, one height is used for every part a row may go to
    // * (a row is scaled to it, the slicer cuts all the next pieces of a row
    // * for it), and it must not be larger than the room of the parts after
    // * the first one.
    // * A part that starts a page after another part has neither frame: it
    // * is open at both cuts. The part of a table that moves to the next page
    // * whole starts the table there, so it has the top frame.
    const partShell = (rowsTop - frameTop)
      + (rowsBottomShell - frameBottom)
      + 2 * this._signpostHeight;
    this._currentPageFullPartHeight = this._currentFullPageHeight - partShell;
    this._currentFirstFullPartHeight = (this._currentFirstFullPageHeight ?? this._currentFullPageHeight) - partShell - frameTop;
    // LEGACY(part-edges): the frame was kept in every part, on both sides.
    // const partShell = rowsTop
    //   + rowsBottomShell
    //   + 2 * this._signpostHeight;
    // this._currentPageFullPartHeight = this._currentFullPageHeight - partShell;
    // this._currentFirstFullPartHeight = (this._currentFirstFullPageHeight ?? this._currentFullPageHeight) - partShell;
  }

  _getTableVerticalBorderSpacing() {
    // * Used for the space under the THEAD (see _getHeadSpacerOfRow).
    // * It is not used for the spacing below the last row: that is measured
    // * with the rest of the bottom of the table (see
    // * _collectCurrentTableMetrics).
    // * The vertical border-spacing of the table, or 0 when the borders are
    // * collapsed (then the spacing is not drawn). The computed value is one
    // * length for both directions, or two: horizontal, then vertical.
    const style = this._DOM.getComputedStyle(this._currentElement);
    if (style.borderCollapse !== 'separate') return 0;
    return parseFloat(String(style.borderSpacing).split(' ').at(-1)) || 0;
  }

  _getDistributedRows(entries) {
    // 🤖 Build the logical row array that paginator consumes: tbody rows plus trailing tfoot when present.
    return [
      ...entries.rows,
      ...(entries.tfoot ? [entries.tfoot] : [])
    ]
  }

  _updateCurrentTableDistributedRows() {
    // * Rows that we distribute across the partitioned table
    this._currentRows = this._getDistributedRows(this._currentTableEntries);
  }

  // ===== Guards / Analysis =====

  _analyzeCurrentTableStructure() {
    // Analyze rows/columns for unsupported features and irregularities.
    // Sets non-fatal flags; current behavior is unchanged.

    const entries = this._currentTableEntries;
    const rows = (this._currentRows || []);

    const flags = this._node.computeRowFlags({
      rows,
      DOM: this._DOM,
      cellTagFilter: (tag, cell) => {
        const containerTag = this._DOM.getElementTagName(cell.parentNode);
        return containerTag !== 'TFOOT' && (tag === 'TD' || tag === 'TH');
      },
    });

    this._currentTableHasRowspan = flags.hasRowspan;
    this._currentTableHasColspan = flags.hasColspan;
    this._currentTableInconsistentCells = flags.inconsistentCells;

    if (this._debug._) {
      if (flags.hasRowspan) {
        console.warn('[table.guard] ROWSPAN detected — slicing not implemented; applying conservative fallback.', { table: this._currentElement });
      }
      if (flags.hasColspan) {
        console.warn('[table.guard] COLSPAN present — handled within-row slicing; monitor results.', { table: this._currentElement });
      }
      if (flags.inconsistentCells) {
        console.warn('[table.guard] Inconsistent cell counts across rows — results may vary.', { table: this._currentElement });
      }
    }

    // TODO(table): if irregular, prefer fallback strategy:
    // - avoid physical split; scale problematic rows to full-page window;
    // - or early return [] to keep the original table intact.
  }

  _updateCurrentTableEntriesAfterSplit(index, newRows) {
    // 🤖 Persist newly generated slices inside cached table entries so future geometry reads the updated row list.
    this._currentTableEntries.rows.splice(index, 1, ...newRows);
  }

  // ===== Split Geometry =====

  _setCurrentTableFirstSplitBottom(splitStartRowIndexes) {
    // * The first part starts on the current page, under what is above the
    // * table. When even the CAPTION and the THEAD do not fit there, the
    // * first row starts below this window and has no room in it. Such a row
    // * is handled as any row that has less room left than its least piece:
    // * it moves, and as it is the first row, the table moves to the next
    // * page whole (see _registerPageStartAt). When the row is cut, its first
    // * piece is planned with the room of the part it moves to (see
    // * startsPartHeight in _resolveSplittableRow).
    this._updateSplitBottom(this._currentTableFirstPartContentBottom, 'start with a short first part');
    // LEGACY(part-edges): the table moved whole here, before the first row
    // was checked. The check of the row gives the same result.
    // const firstPartBottom = this._currentTableFirstPartContentBottom;
    // if (this._node.getTop(this._currentRows[0], this._currentElement) > firstPartBottom) {
    //   this._debug._ && console.log(`The Row 0 goes to the 2nd page`);
    //   this._registerPageStartAt(0, splitStartRowIndexes, 'SPECIAL CASE: even the header does not fit on the current page');
    // } else {
    //   this._updateSplitBottom(firstPartBottom, 'start with a short first part');
    // }
  }

  _replaceCurrentTableRowWithSlices(rowIndex, rowSlices) {
    // * The pieces of a cut row take its place in the rows of the table, and
    // * the list of rows the split goes through is built again from them.
    this._node.applyRowSlicesToEntriesAfterRowSplit(this._currentTableEntries, rowIndex, rowSlices);
    this._updateCurrentTableDistributedRows();
    if (this._currentTableRecordedParts) {
      this._currentTableRecordedParts.currentRows = this._currentRows;
    }
    this._refreshCurrentTableRowFlags();
  }

  _refreshCurrentTableRowFlags() {
    // * The flags of the structure of the rows (ROWSPAN, COLSPAN, a different
    // * number of cells) are computed again after each cut. This reads the
    // * attributes of the cells only, with no layout. Nothing reads these
    // * flags yet: they are kept for a fallback for irregular tables
    // * (see _analyzeCurrentTableStructure).
    const flags = this._node.computeRowFlags({
      rows: this._currentRows || [],
      DOM: this._DOM,
      cellTagFilter: (tag, cell) => {
        const parent = cell?.parentNode;
        const containerTag = parent ? this._DOM.getElementTagName(parent) : undefined;
        return containerTag !== 'TFOOT' && (tag === 'TD' || tag === 'TH');
      },
    });
    if (!flags) return;
    this._currentTableHasRowspan = Boolean(flags.hasRowspan);
    this._currentTableHasColspan = Boolean(flags.hasColspan);
    this._currentTableInconsistentCells = Boolean(flags.inconsistentCells);
  }

  _registerPageStartAt(index, splitStartRowIndexes, reason = 'register page start') {
    // * A part does not start inside a ROWSPAN group: it starts at the first
    // * row of the group, and the whole group goes to the next part
    // * (see _collectCurrentTableSpanGroups). If the group already starts
    // * the current part, it does not fit in a part at all: it becomes a part
    // * of its own and is reduced as one block (see _startSpanGroupBlock).
    const groupStart = this._getSpanGroupStartIndex(index);
    if (groupStart < index) {
      const partStart = this._getPartStartOfRow(index, splitStartRowIndexes, this._currentMovedWhole ? 0 : -1);
      if (groupStart <= partStart) {
        this._startSpanGroupBlock({ index, partStart, splitStartRowIndexes });
        return;
      }
      this._record(DECISION.partStartMovedToSpanGroup, {
        row: this._currentRows[index],
        detail: `the part starts at ${this._rowLabel(this._currentRows[groupStart])}`,
      });
      this._debug._ && console.log(`🔗 Row # ${index} is in a ROWSPAN group: the part starts at its first row # ${groupStart}`);
      index = groupStart;
      reason = `${reason} (from the first row of its ROWSPAN group)`;
    }
    super._registerPageStartAt(index, splitStartRowIndexes, reason);
  }

  // * A part that starts with a piece of a cut row has the space under the
  // * THEAD (see _getHeadSpacerOfRow), so it has less room for rows.
  _getExtraTopRoomOfPartAt(rowIndex) {
    if (!this._isRowContinuedFromAbove(rowIndex)) {
      return 0;
    }
    const source = this._currentPieceSources.get(this._currentRows[rowIndex]);
    return -(this._currentHeadSpacers?.get(source)?.room || 0);
  }

  /**
   * The space under the THEAD of a part that starts with a piece of a cut
   * row, or null when there is none.
   *
   * A cut removes the top padding of the cells of the piece (clean cut, see
   * markSliceCutsInRows), so their content would stand right under the
   * THEAD. The part gives the padding back as space under the THEAD: an
   * empty row at the end of the THEAD of the part (see _addHeadSpacer). So
   * the piece starts under the THEAD as the row does, and there is no line
   * at the cut. A table without a THEAD gets no space: the piece starts at
   * the top of its part, under the signpost.
   *
   * The space is the largest top padding of the cells of the row. In the
   * separate border model, the empty row has the vertical border-spacing
   * above it too, so it is made lower by that spacing, and the space is
   * never less than the spacing. With collapsed borders, the empty row adds
   * its own height only.
   *
   * @returns {{ height: number, room: number } | null} the height of the
   *   empty row, and the room it takes from the part
   */
  _getHeadSpacerOfRow(row, shells) {
    if (!this._currentTableEntries?.thead) {
      return null;
    }
    this._currentHeadSpacers ||= new WeakMap();
    if (this._currentHeadSpacers.has(row)) {
      return this._currentHeadSpacers.get(row);
    }
    const padding = Math.max(0, ...(shells?.parts || []).map(part => part.paddingTop || 0));
    let spacer = null;
    if (padding > 0) {
      const spacing = this._getTableVerticalBorderSpacing();
      spacer = {
        height: Math.max(0, padding - spacing),
        room: Math.max(padding, spacing),
      };
    }
    this._currentHeadSpacers.set(row, spacer);
    return spacer;
  }

  // * The last row ends the table, and the part where it ends draws the
  // * bottom frame of the table (see _collectCurrentTableMetrics). The
  // * other rows end at cuts, where a part has no frame.
  _getExtraBottomRoomOfRow(rowIndex) {
    const isLastRow = rowIndex === (this._currentRows?.length ?? 0) - 1;
    return isLastRow ? -this._getEndBelowRows() : 0;
  }

  // * What stands below the last row in the last part, besides the spacing
  // * that every part has: the bottom frame of the table, and the bottom
  // * edges of the parents when the table is their last child
  // * (_currentTailBelow). Such a parent ends right after the table, on the
  // * page of its last part.
  _getEndBelowRows() {
    return (this._currentTableFrameBottom || 0) + (this._currentTailBelow || 0);
  }

  _getSplitStepsState() {
    // * The ways to keep the TFOOT with the last row are each tried once per
    // * row (see _keepTfootWithLastRow): the sets of rows they were tried
    // * for only grow, and the accident is started once.
    return [
      ...super._getSplitStepsState(),
      Boolean(this._currentTableTfootAccident),
      this._currentTableTfootCheckedRows?.size ?? 0,
      this._currentTableTfootScaledRows?.size ?? 0,
      this._currentTableTfootReduceHereTriedRows?.size ?? 0,
    ];
  }

  // * The elements of a TR that may have a set height: the TR and its cells.
  // * The TFOOT keeps its own rules (see _keepTfootWithLastRow).
  _getSetHeightElementsOfRow(row) {
    if (this._DOM.getElementTagName(row) === 'TFOOT') return [];
    return [row, ...this._getCellsOfRow(row)];
  }

  // * The last part of a table has no signpost below it, and it ends with
  // * the TFOOT: the last row of the TBODY gets the room of the signpost back
  // * and gives the room of the TFOOT and of the frame below it.
  _getExtraRoomOfLastPartForRow(index) {
    const rows = this._currentRows || [];
    const tfoot = this._DOM.getElementTagName(rows.at(-1)) === 'TFOOT' ? rows.at(-1) : null;
    const lastBodyIndex = rows.length - (tfoot ? 2 : 1);
    if (index !== lastBodyIndex) return 0;
    if (!tfoot) return this._signpostHeight;
    const tfootSpan = this._node.getBottom(tfoot, this._currentElement) - this._node.getBottom(rows[index], this._currentElement);
    return this._signpostHeight - tfootSpan + this._getExtraBottomRoomOfRow(rows.length - 1);
  }

  _getExtraRoomOfPartThatMovesWhole() {
    // * The table moves to the next page whole: its first part starts that
    // * page and has no signpost above it. The room of a part that starts
    // * a page (_currentFullPartHeight) keeps room for two signposts, because
    // * before the table has a part it is also the size the rows are cut and
    // * reduced for, and it must fit the parts after the first one. Only the
    // * first part gets back the room of the top signpost: its window, and
    // * the first piece of row 0 when that row is cut for the new page (see
    // * startsPartHeight in _resolveSplittableRow). The next pieces of the
    // * row go to parts with both signposts.
    return this._signpostHeight;
  }

  _getRowTop(row, table) {
    return this._node.getTop(row, table);
  }

  _getRowBounds(row, table) {
    return this._node.resolveRowBoundsGeneric(row, table);
  }

  _forwardOverflowFallback(params) {
    // * The last row before the TFOOT that does not fit and cannot be cut
    // * would move to a new part. If it would be reduced there anyway, it may
    // * be reduced here instead (see _reduceRowBeforeTfootHere).
    if (params.branch === 'splitFailure' && this._reduceRowBeforeTfootHere(params)) {
      // * Measure the reduced row again.
      return params.rowIndex - 1;
    }
    return super._forwardOverflowFallback(params);
  }

  _reduceRowBeforeTfootHere({ rowIndex, row, splitStartRowIndexes }) {
    // * The last row before the TFOOT does not fit in the rest of the page
    // * and cannot be cut, for example a row with an image that must keep
    // * its size. Usually it moves to a new part. But the TFOOT must go with
    // * it (see _keepTfootWithLastRow), and if the row and the TFOOT do not
    // * fit together in the new part either, the row is reduced there anyway.
    // * Then the same choice is made as for a row that fits but leaves no
    // * room for the TFOOT: the row is reduced here, when the room here is
    // * close to the room there (see _reduceLastRowHereForTfoot).
    // * Returns true when the row is reduced. Each row is tried once.
    const rows = this._currentRows;
    const tfoot = rows[rowIndex + 1];
    const isLastRowBeforeTfoot = rowIndex + 1 === rows.length - 1
      && this._DOM.getElementTagName(tfoot) === 'TFOOT';
    if (!isLastRowBeforeTfoot || this._currentTableTfootReduceHereTriedRows.has(row)) {
      return false;
    }
    this._currentTableTfootReduceHereTriedRows.add(row);
    // * Rows with ROWSPAN and no-break rows are not reduced here, as in the
    // * rest of the split.
    // * A row that already starts its part has no better place to go.
    const partStart = this._getPartStartOfRow(rowIndex, splitStartRowIndexes, this._currentMovedWhole ? 0 : -1);
    if (this._rowHasSpan(row) || this._isRowInSpanGroup(row) || this._isRowNoBreak(row) || rowIndex === partStart) {
      return false;
    }
    const table = this._currentElement;
    const rowTop = this._node.getTop(row, table);
    const rowBottom = this._node.getBottom(row, table);
    const tfootSpan = this._node.getBottom(tfoot, table) - rowBottom;
    // * The last part has no bottom signpost (see _evaluateAndResolveRow).
    const extraCapacity = this._node.calculateFinalPartReclaimedHeight({ signpostHeight: this._signpostHeight });
    // * The room is exact, as in _keepTfootWithLastRow.
    const roomWithTfoot = this._currentSplitBottom + extraCapacity - tfootSpan - rowTop;
    return this._reduceLastRowHereForTfoot({
      lastRow: row,
      lastRowIndex: rowIndex,
      rowTop,
      rowBottom,
      tfootSpan,
      extraCapacity,
      roomWithTfoot,
    });
  }

  // ===== Overflow / Scaling =====

  _scaleProblematicCellsToHeight(row, targetHeight, shellsOpt) {
    // * Reduces the content of the cells that go past the target height, so
    // * that the row fits in it. The TR and the other cells are not changed.
    // * The shells of the cells (their padding and borders) are measured once
    // * per row and may be passed in (shellsOpt).
    // * The slicer reduces single blocks inside a cell, such as an image,
    // * while it plans a cut (see getSplitPoints). This reduces whole cells,
    // * when the row is not cut: a row that already has the most room it can
    // * get (see decideRowOverflow), the first piece of a cut row, and the
    // * last row kept with the TFOOT (see _keepTfootWithLastRow).
    const scaled = this._node.scaleRowCellsToHeight({
      ownerLabel: 'table',
      DOM: this._DOM,
      row,
      targetHeight,
      cachedShells: shellsOpt,
      getRowShellHeightsCallback: this._getRowShellHeights.bind(this),
      scaleCellsToHeightCallback: this._node.scaleCellsToHeight.bind(this._node),
    });
    scaled && this._record(DECISION.rowReduced, { row, values: { targetHeight } });
    return scaled;
  }

  _getRowShellHeights(row) {
    // 🤖 Cache per-cell shell heights so repeated scaling passes reuse the same geometry snapshot for the row wrapper.
    // * Get per-TD shell heights for a TR with caching.
    // * Uses a WeakMap per split run to avoid recomputation and to ensure automatic cleanup
    // * after TR nodes are replaced by splitting.
    // * The smallest height of the row (see _getMinRowHeight) is measured
    // * with the shells, in the same layouts of the table.
    const measure = () => this._node.getTableRowShellHeights(row, { minRowLines: this._minPartLines });
    if (!this._currentRowShellCache) {
      // Fallback: if cache is not initialized for some reason, compute directly.
      return measure();
    }
    if (this._currentRowShellCache.has(row)) {
      return this._currentRowShellCache.get(row);
    }
    const shells = measure();
    this._currentRowShellCache.set(row, shells);
    return shells;
  }

  _getMinRowHeight(row) {
    // * The height the row takes with the smallest number of lines a part
    // * may have (_minPartLines) in each of its cells. It is measured with
    // * the shells of the row (see getTableRowShellHeights): each measurement
    // * of the row puts elements into the table and costs a layout of the
    // * whole table, so the two share their layouts.
    return this._getRowShellHeights(row).minRowHeight;
  }

  // ===== Builders =====
  // 👪👪👪👪👪👪👪👪👪👪👪👪👪👪👪👪

  // *️⃣ Create a non-first table slice.
  _createTableSlice({ startId, endId, table, tableEntries }) {
    this._debug._ && console.group(`[CREATE Table Slice] range: [${startId}, ${endId})`);

    // * endId can be Infinity
    // * startId > 0 (The first part is the original table with the first part, which has at least 1 row)
    this.strictAssert(Number.isInteger(startId) && (Number.isInteger(endId) || endId === Infinity),
    `[createTableSlice] invalid bounds: startId=${startId}, endId=${endId}`);
    const rowsLen = (tableEntries && tableEntries.rows) ? tableEntries.rows.length : 0;
    this.strictAssert(rowsLen >= 0, `[createTableSlice]: invalid rows length: ${rowsLen}`);
    this.strictAssert(startId > 0 && endId > 0 && startId < endId,
      `[createTableSlice] out-of-range slice [${startId}, ${endId}) for rowsLen=${rowsLen}`);

    const partEntries = tableEntries.rows.slice(startId, endId);

    const _tableWrapper = this._node.createSliceWrapper(table);

    const thead = this._DOM.cloneNode(tableEntries.thead);
    if (thead && this._isRowContinuedFromAbove(startId)) {
      const source = this._currentPieceSources.get(this._currentRows[startId]);
      this._addHeadSpacer(thead, this._currentHeadSpacers?.get(source));
    }

    const tableSlice = this._node.createTable({
      wrapper: _tableWrapper,
      colgroup: this._DOM.cloneNode(tableEntries.colgroup),
      caption: this._DOM.cloneNode(tableEntries.caption),
      thead,
      // * Move the original TFOOT, do not clone it: the original table stays
      // * as the first part, and the TFOOT belongs only to the final part.
      tfoot: endId === Infinity ? tableEntries.tfoot : null,
      tbody: partEntries,
    });

    this.logGroupEnd('[CREATE Table Slice]');
    return tableSlice
  }

  // * The rows keep their numbers in the parts (see _keepNumbersInParts).
  _keepRowNumbersInTableParts(partTables, splitStartRowIndexes) {
    const rows = this._currentTableEntries.rows;
    const parts = partTables.map((table, i) => {
      const first = rows[i === 0 ? 0 : splitStartRowIndexes[i - 1]];
      const last = rows[(i < splitStartRowIndexes.length ? splitStartRowIndexes[i] : rows.length) - 1];
      return {
        container: first?.parentElement,
        first: this._getSourceRow(first),
        last: this._getSourceRow(last),
      };
    }).filter(part => part.container);
    this._keepNumbersInParts({
      parts,
      period: 12,
      createHidden: () => this._node.create('tr'),
    });
  }

  // * Adds the space under the THEAD of a part (see _getHeadSpacerOfRow): an
  // * empty row with one cell across all the columns, with no border, no
  // * padding and no background, so that only the space is seen. The styles
  // * are important: the styles of the document for the cells of the THEAD
  // * must not apply to it.
  _addHeadSpacer(thead, spacer) {
    if (!spacer) {
      return;
    }
    const columns = [...(thead.rows?.[0]?.cells || [])]
      .reduce((sum, cell) => sum + (cell.colSpan || 1), 0) || 1;
    const row = this._node.create('tr');
    const cell = this._node.create('td');
    cell.colSpan = columns;
    const none = { border: ['none', 'important'], background: ['none', 'important'] };
    this._DOM.setStyles(row, none);
    this._DOM.setStyles(cell, {
      ...none,
      padding: ['0', 'important'],
      height: [`${spacer.height}px`, 'important'],
    });
    this._DOM.insertAtEnd(row, cell);
    this._DOM.insertAtEnd(thead, row);
  }

  _createTableSlices({ splitPoints, table, tableEntries }) {
    return splitPoints.map((startId, index, array) => {
      return this._createTableSlice({
        startId,
        endId: (index === array.length - 1) ? (Infinity) : array[index + 1],
        table,
        tableEntries,
      });
    });
  }

  /**
   * The elements of the page of each part after the first one: the
   * signpost above the part, the part, and the signpost below it, which
   * the last part does not have (this._signpostHeight > 0). The page
   * breaks between the parts are put by _putEachPartOnNewPage.
   *
   * @param {HTMLElement[]} slices - the tables of the parts after the first
   * @returns {HTMLElement[][]}
   */
  _addSignpostsToParts(slices) {
    return slices.map((slice, index) => [
      this._createTopSignpost(),
      slice,
      index < slices.length - 1 ? this._createBottomSignpost() : null,
    ].filter(Boolean));
  }

  // LEGACY(part-page-breaks): not called. Replaced by _addSignpostsToParts
  // with _putEachPartOnNewPage, which puts the page breaks before the parts
  // of tables and grids in one place.
  _extendTableSlices(slices) {
    // * Add continuation labels (this._signpostHeight > 0).
    return slices.reduce((acc, slice, index, array) => {
      const isFirst = index === 0;
      const isLast = index === array.length - 1;

      // * Add a caption for the bottom cut of the very first part
      // * (it does not belong to this array, and its elements will be inserted
      // * after the first part—the original table).
      isFirst && acc.push(this._createBottomSignpost());

      // * Each part starts a new page (see _putEachPartOnNewPage in
      // * rowSplitter.js): the split chose its page, and its cut edges and
      // * signposts are made for that page. The break also keeps the top
      // * signpost from going over to the previous page when the part
      // * before it is short.
      acc.push(this._node.createForcedPageBreak());
      acc.push(this._createTopSignpost());
      acc.push(slice);
      !isLast && acc.push(this._createBottomSignpost());

      return acc;
    }, []);
  }

  _createTopSignpost() {
    // 🤖 Build the continuation label shown above intermediate table parts.
    // TODO(config): move signpost text/height to external config
    return this._node.createSignpost('(table continued)', this._signpostDrawnHeight)
  }

  _createBottomSignpost() {
    // 🤖 Build the continuation label shown below non-final parts to hint at more rows ahead.
    // TODO(config): move signpost text/height to external config
    const signpost = this._node.createSignpost('(table continues on the next page)', this._signpostDrawnHeight);
    signpost && this._node.markBottomSignpost(signpost);
    return signpost
  }

  _replaceRowWithPieces({ evaluation, newRows }) {
    // * The pieces of a cut row take its place in the table and in the list
    // * of rows. Each piece starts a part of its own (see
    // * _startPartAtPieceOfCutRow).
    const { row, rowIndex } = evaluation;
    this._replaceRowInDOM(row, newRows);
    this._replaceCurrentTableRowWithSlices(rowIndex, newRows);
  }

  // LEGACY(row-pieces-plan): not called. Each piece of a cut row starts
  // a part of its own (see _startPartAtPieceOfCutRow), and the plan of the
  // cut decides what fits in the last part (see planLastPartOfRow).
  // The join mended the cut after it was made, and it measured the pieces
  // without the edges the cut took away: two pieces could fit together
  // where their content does not fit uncut.
  _joinPieceToPrevious(rowIndex, splitStartRowIndexes) {
    // * A piece of a cut row that stays in the same part as the piece
    // * before it is joined to it: two pieces of one row must not stand
    // * apart on one page, with the cut between them drawn open.
    // * The pieces are planned for the room of a full part, so a piece
    // * usually starts a part of its own. But a piece may end early, to
    // * keep at least two lines of a paragraph for the next piece, and the
    // * last part of the table gets back the room of its bottom signpost:
    // * then the next piece may fit under it.
    // * The content of each cell of the piece is moved into the same cell
    // * of the piece before it, and the piece is removed. The cut edge
    // * between them goes away: the joined piece gets the bottom edge of the
    // * piece, open if the row goes on to the next part, closed if the row
    // * ends there. Returns true when the piece is joined; the row before it
    // * is then measured again.
    const piece = this._currentRows[rowIndex];
    const previous = this._currentRows[rowIndex - 1];
    const source = this._currentPieceSources?.get(piece);
    if (!source || !previous || this._currentPieceSources.get(previous) !== source) {
      return false;
    }
    // * The piece and the piece before it are in one part unless a part
    // * starts at the piece (see _getPartStartOfRow).
    if (this._getPartStartOfRow(rowIndex, splitStartRowIndexes, 0) === rowIndex) {
      return false;
    }
    if (!this._node.hasMark(piece, 'cleanBottomCut')) {
      this._closeBottomEdgeOfPiece(previous);
    }
    this._DOM.moveRowContent(piece, previous);
    this._DOM.removeNode(piece);
    // * The piece leaves the rows of the table, and the list of rows the
    // * split goes through is built again (as after a cut, see
    // * _replaceCurrentTableRowWithSlices).
    this._replaceCurrentTableRowWithSlices(rowIndex, []);
    // * The rows after the piece move up by one, and so do the starts of the
    // * parts that begin there.
    splitStartRowIndexes.forEach((start, i) => {
      if (start > rowIndex) splitStartRowIndexes[i] = start - 1;
    });
    this._record(DECISION.rowPieceJoined, {
      row: piece,
      detail: `joined to ${this._rowLabel(previous)}`,
    });
    return true;
  }

  // LEGACY(row-pieces-plan): not called; it closed the bottom edge of a piece
  // that another piece was joined to (see _joinPieceToPrevious).
  _closeBottomEdgeOfPiece(piece) {
    // * The piece ends its row: its bottom edge is not a cut any more. The
    // * cut marks are on the TR and on all its cells (see
    // * markSliceCutsInRows).
    [piece, ...this._DOM.getChildren(piece)].forEach(element => {
      this._node.clearMark(element, 'cleanBottomCut');
    });
  }

  _replaceRowInDOM(row, newRows) {
    // 🤖 Swap the original TR with generated slices, tagging the source row for debug visibility.
    this._recordRowCut(row, newRows);
    this._debug._ && this._DOM.setAttribute(row, '.🚫_must_be_removed');
    this._DOM.insertInsteadOf(row, ...newRows);
  }

}
