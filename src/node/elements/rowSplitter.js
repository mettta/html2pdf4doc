import * as Logging from '../../utils/logging.js';
import * as Paginator from './structuredElementPaginator.js';
import { DECISION } from '../../journal/decisions.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';
import { ROW_OVERFLOW_ACTION } from '../modules/pagination/overflow.js';
import { ROW_SPLIT_OUTCOME } from '../modules/pagination/resolution.js';
import { runSteps, runStepsWithPauses } from '../../utils/steps.js';

/**
 * The steps that Table and Grid take in the same way when they split an
 * element into parts by its rows.
 *
 * The split walks the rows of the element and keeps the window of the
 * current part: the part ends at the split bottom, in the coordinates of the
 * element. A row that does not fit starts a new part, and the window moves
 * to the page that part starts. The element remembers the rows where its
 * parts start, and whether it moves to the next page whole.
 *
 * Table and Grid extend this class. They collect and measure their own rows
 * and build their own parts. The base class keeps the window, starts the
 * parts, moves or reduces a row that is not cut, places the pieces of a cut
 * row, and writes the journal of decisions. A subclass defines:
 * - _getRowTop(row, element): the top of a row in the coordinates of the
 *   element (a table row is a TR, a grid row is an array of cells);
 * - _getRowBounds(row, element): the top and the bottom of a row in the
 *   coordinates of the element. A grid row is measured by its cells;
 * - _scaleProblematicCellsToHeight(row, targetHeight): reduce the content of
 *   the cells of a row that overflow, so that the row fits in the target
 *   height. The row itself (a TR, the cells of a grid row) keeps its
 *   structure. Returns true when something is reduced;
 * - _replaceRowWithPieces({ evaluation, newRows, extraCapacity }): put the
 *   pieces of a cut row in its place, in the element and in the list of rows.
 * - *_splitSteps(...): the split itself, as a generator that yields after
 *   each row (see split and splitWithPauses below).
 * A subclass may define:
 * - _getExtraRoomOfPartThatMovesWhole(): the room the first part gets on top
 *   of _currentFullPartHeight when the element moves to the next page whole
 *   (0 by default).
 * - _getExtraTopRoomOfPartAt(rowIndex): the room a part that starts at the
 *   row gets on top of _currentFullPartHeight, because its top edge takes
 *   less than the edge the room was counted with (0 by default).
 * - _getExtraBottomRoomOfRow(rowIndex): the same for the edge of the part
 *   below the row, when the part ends at this row (0 by default). It may be
 *   less than 0: then the edge below this row takes more.
 */
// * The message for an element whose set height is reduced to the room of
// * a part (see _fitSetHeightsToParts).
const SET_HEIGHT_REDUCED_MESSAGE = 'The set height of a cell of a table or a grid is more than a printed page can hold. The height is reduced so that the cell fits on the page, or removed when the content of the row is taller than the page.';

export default class RowSplitter {
  /**
   * @param {Object} params
   * @param {Object} params.config
   * @param {Object} params.DOM
   * @param {Object} params.node
   * @param {Object} params.selector
   * @param {string} params.elementKind - 'table' or 'grid': the name of the
   *   element in the journal and the key of its debug flags in the config
   */
  constructor({ config, DOM, node, selector, elementKind }) {
    // * From config:
    this._debug = config.debugMode ? { ...config.debugConfig[elementKind] } : {};
    this._assert = config.consoleAssert ? true : false;
    Object.assign(this, Logging);

    // * Private
    this._DOM = DOM;
    this._selector = selector;
    this._node = node;
    this._elementKind = elementKind;
  }

  /**
   * Splits the element into parts at once (see _splitSteps of the subclass
   * for the parameters). For a caller that cannot wait, such as the slicer
   * that cuts a table inside a table cell.
   *
   * @returns {Element[]} the parts, or [] when the element is not split
   */
  split(...params) {
    // * Only the slicer calls this: it cuts the content of a cell or an
    // * element that is being split, and the element split here stands
    // * inside it (see getSplitChildren). Its parts are placed on pages by
    // * the element they stand in (see _putEachPartOnNewPage).
    this._splitIsNested = true;
    return runSteps(this._splitSteps(...params));
  }

  /**
   * The same as split, with pauses between the rows when they are due, so
   * that the progress of the layout is seen while a long element is split
   * (see progress.js). The parts are the same.
   *
   * @returns {Promise<Element[]>}
   */
  splitWithPauses(...params) {
    this._splitIsNested = false;
    return runStepsWithPauses(this._splitSteps(...params), this._node._context?.progress);
  }

  _resetSplitState() {
    // * The element being split.
    this._currentElement = undefined;
    // * The rows the split goes through. The pieces of a cut row take its
    // * place in this list.
    this._currentRows = undefined;
    // * The bottom of the window of the current part, in the coordinates of
    // * the element.
    this._currentSplitBottom = undefined;
    // 🤖 Keep raw split-bottom checkpoints for debugging;
    // todo: table.paginator can expose this to DevTools timelines.
    this._currentSplitBottomLog = [];
    // * The indexes of the rows where the parts after the first one start.
    this._currentSplitStarts = undefined;
    // * Nothing of the element stays on the current page: it moves to the
    // * next page whole.
    this._currentMovedWhole = undefined;
    // * The bottoms a row was measured at in each window
    // * (see _checkRowProgress).
    this._currentRowMeasures = undefined;
    // * The room of a part that starts a page: for a part after another part,
    // * and for the element that moves to the next page whole
    // * (see _currentFullPartHeight).
    this._currentPageFullPartHeight = undefined;
    this._currentFirstFullPartHeight = undefined;
    // * The labels of the rows in the journal of decisions: "row-N" for the
    // * N-th row, "row-N/K" for the K-th piece of a cut row.
    this._currentRowLabels = undefined;
    // * The row each piece of a cut row comes from (see _applyRowSplitResult).
    this._currentPieceSources = undefined;
    // * The place of each element of a row among its siblings, before the
    // * split (see _keepNumbersInParts).
    this._currentPlaces = undefined;
  }

  // ===== Journal of decisions =====

  _rowLabel(row) {
    return (row && this._currentRowLabels?.get(row)) ?? null;
  }

  _record(decision, { row = null, reason = null, detail = null, level = 'decision', values = {} } = {}) {
    // * Adds a record about the current element to the journal of decisions.
    const journal = this._node._context?.journal;
    if (!journal || !this._currentElement) return;
    journal.record({
      owner: this._currentElement,
      ownerKind: this._elementKind,
      target: row ? this._rowLabel(row) : null,
      decision,
      reason,
      detail,
      level,
      values,
    });
  }

  _reportIssue({ kind, message, row = null, element = null, reason = null, values = {}, decision = kind, ...rest }) {
    // * A problem of the layout of the current element: the user gets it as
    // * a layout issue, and the journal of decisions gets it as a warning
    // * about the row, with the reason and the values (see
    // * LayoutIssues.report). The element of the issue is the row (its first
    // * cell in a grid), unless another one is given.
    this._node._context?.layoutIssues.report({
      kind,
      message,
      element: element || (row ? this._getIssueElementOfRow(row) : this._currentElement),
      ...rest,
      record: this._currentElement ? {
        owner: this._currentElement,
        ownerKind: this._elementKind,
        target: row ? this._rowLabel(row) : null,
        decision,
        reason,
        values,
      } : {},
    });
  }

  _recordRowCut(row, pieces) {
    // * Each piece of a cut row gets the label of the row with its number,
    // * "row-N/K", and the cut is written to the journal.
    const label = this._rowLabel(row);
    pieces.forEach((piece, index) => {
      label && this._currentRowLabels.set(piece, `${label}/${index + 1}`);
    });
    this._record(DECISION.rowCut, { row, values: { pieces: pieces.length } });
  }

  _applyFirstPieceReductions(row, reductions) {
    // * The question whether a row starts in a window (_fitRowStart) applies
    // * only the reductions of the blocks of the first piece (inFirstPart):
    // * the ones at the start of the first part, and the ones that end it.
    // * The row is cut in the same window after the question, and the cut
    // * plans the next pieces itself. A plan of the question may place the
    // * next pieces otherwise than the cut, for example by the rows of
    // * a nested table, which it counts as blocks: a reduction of a block
    // * there would be made for a part the cut does not have.
    const firstPiece = (reductions || []).filter(reduction => reduction.inFirstPart === true);
    this._node.applyCellReductions(firstPiece);
    this._recordBlockReductions(row, firstPiece);
  }

  _recordBlockReductions(row, reductions) {
    // * The slicer may reduce a block that cannot be cut, such as an image,
    // * while it plans the cut of a row (see getSplitPointsPerCells). Each
    // * reduction is written to the journal, with the height the block is
    // * reduced to and whether it is in the first piece of the row.
    (reductions || []).forEach(({ reducedHeight, inFirstPart }) => {
      this._record(DECISION.blockReducedInRow, {
        row,
        values: { reducedHeight, inFirstPart: Boolean(inFirstPart) },
      });
    });
  }

  // ===== Split Geometry =====

  /**
   * The height of a part of the element that starts a new page.
   *
   * A part after another part starts at the top of a page and gets a whole
   * page. But when nothing of the element stays on the current page, the
   * element moves to the next page whole, and the elements that must stay
   * with it, such as a heading or the title of the block it is in, move with
   * it. Then the element gets only the room under them (firstFullPageHeight
   * in split). The decisions made before the element has a part, such as
   * whether a row fits if it moves on, and the window of the part that moves
   * whole use that room. Without it, the element would be measured for
   * a whole page and go past the bottom of the page under the heading.
   *
   * For a table, this is the room for its rows: a part also has the caption
   * and the THEAD (see _collectCurrentTableMetrics in table.js).
   */
  get _currentFullPartHeight() {
    const movesWithTheElementsBefore = !this._currentMovedWhole && !this._currentSplitStarts?.length;
    return movesWithTheElementsBefore ? this._currentFirstFullPartHeight : this._currentPageFullPartHeight;
  }

  /**
   * Updates the split bottom: the bottom of the window of the current part,
   * in the coordinates of the element.
   * Accepts either a numeric value (absolute bottom) or a row from which
   * the bottom is computed: the top of the row (see _getRowTop) and the room
   * of a part that starts a page.
   *
   * @param {number|HTMLElement|HTMLElement[]} rowOrValue
   * @param {string} [message]
   */
  _updateSplitBottom(rowOrValue, message = 'unknown case') {
    const previous = this._currentSplitBottom;
    let next;
    if (typeof rowOrValue === 'number') {
      next = rowOrValue;
    } else if (!rowOrValue || !this._currentElement) {
      // * There is no row to start the window from: the window stays.
      next = this._currentSplitBottom || 0;
    } else {
      next = this._getRowTop(rowOrValue, this._currentElement) + (this._currentFullPartHeight || 0);
    }
    this._currentSplitBottom = next;
    this._currentSplitBottomLog.push(next);
    Paginator.logSplitBottomUpdate({
      label: this._elementKind,
      previous,
      next,
      source: rowOrValue,
      message,
      splitBottomLog: this._currentSplitBottomLog,
      debug: this._debug,
    });
  }

  /**
   * The start of the part that holds a row, or fallback when the row is in
   * the first part (see getPartStartOfRow).
   */
  _getPartStartOfRow(rowIndex, splitStartRowIndexes, fallback) {
    return Paginator.getPartStartOfRow({ rowIndex, starts: splitStartRowIndexes, fallback });
  }

  /**
   * Each piece of a cut row starts a part of its own. The plan of the cut
   * puts each piece in its own part, and it already knows which content
   * fits together; in a table, also in the last part, which has more room
   * (see planLastPartOfRow in slicers.js). A piece is measured with the edges the
   * cut gave it: without the padding, border and margins on the cut sides
   * (see markSliceCutsInRows). Two pieces measured so are smaller together
   * than the content they come from, so a check of a piece against the
   * window of the piece before it could put them in one part where they do
   * not fit uncut.
   * Returns true when a part is started at the piece; the piece is then
   * checked in the window of that part.
   */
  _startPartAtPieceOfCutRow(rowIndex, splitStartRowIndexes) {
    if (!this._isRowContinuedFromAbove(rowIndex)) {
      return false;
    }
    if (this._getPartStartOfRow(rowIndex, splitStartRowIndexes, 0) === rowIndex) {
      return false;
    }
    this._registerPageStartAt(rowIndex, splitStartRowIndexes, 'A piece of a cut row starts a part of its own');
    return true;
  }

  /**
   * Stops the split when it measures a row again with nothing changed, so
   * that it cannot go round forever.
   * The split loop goes back to a row that it has measured already, to
   * measure it again: after a new part is started, after the row is cut,
   * after the row is reduced, after a step that is tried once per row is
   * used up. Each of these changes something the measurement depends on.
   * A new part moves the bottom of the window and adds a start, a cut
   * changes the list of rows, a used step changes the state of the split
   * (see _getSplitStepsState). These form the key of a measurement, with
   * the index of the row. A reduction changes none of them, only the row
   * itself, and the table may reduce a row more than once in one window
   * (to keep the TFOOT with it, for example): so with the same key the row
   * may be measured again when its bottom is not one it was measured at
   * before. A measurement that repeats an earlier one gives the same
   * result and leads to the same step, so the loop would go round forever:
   * it is an error in the split, and it is reported with what the row was
   * measured at.
   *
   * @param {Object} evaluation - the measurement of the row, with rowIndex
   *   and rowBottom
   */
  _checkRowProgress(evaluation) {
    const { rowIndex, rowBottom } = evaluation;
    // * The full-page attempt of the row is a step taken once for it: its
    // * cells are reduced to the room of a page, and when that does not make
    // * the row lower (a padding, a set height), the row is measured again,
    // * and then it is kept where it is (keepRow, see decideRowOverflow).
    const key = [
      rowIndex,
      this._currentRows.length,
      this._currentSplitBottom,
      this._currentSplitStarts?.length ?? 0,
      ...this._getSplitStepsState(),
      this._node.hasRowFullPageAttempt(this._currentRows[rowIndex]),
    ].join('|');
    // LEGACY(loop-guard-full-page): without the full-page attempt in the key,
    // the measurement after the attempt stopped the layout with an error
    // before the row could be kept.
    this._currentRowMeasures ||= new Map();
    const bottoms = this._currentRowMeasures.get(key);
    if (!bottoms) {
      this._currentRowMeasures.set(key, [rowBottom]);
      return;
    }
    // * The row was reduced since it was measured: its bottom is new.
    if (!bottoms.includes(rowBottom)) {
      bottoms.push(rowBottom);
      return;
    }
    const diagnostic = {
      element: this._elementKind,
      row: this._currentRows[rowIndex],
      rowIndex,
      rows: this._currentRows.length,
      splitBottom: this._currentSplitBottom,
      splitStarts: [...(this._currentSplitStarts || [])],
      steps: this._getSplitStepsState(),
      rowBottoms: [...bottoms, rowBottom],
    };
    this._assert && console.assert(
      false,
      `[${this._elementKind}.split] A row is measured again with nothing changed`,
      diagnostic
    );
    const { row, ...numbers } = diagnostic;
    throw new Error(`[${this._elementKind}.split] A row is measured again with nothing changed: ${JSON.stringify(numbers)}`);
  }

  /**
   * The steps of the split that are taken once and change what happens
   * when a row is measured again (see _checkRowProgress). The element moves
   * to the next page whole once. A subclass adds its own steps.
   *
   * @returns {Array} values that change when such a step is taken
   */
  _getSplitStepsState() {
    return [Boolean(this._currentMovedWhole)];
  }

  // ===== The pages of the parts =====

  /**
   * Puts a forced page break before each part, and returns the parts with
   * the breaks before them, in order, for the pages to place.
   * The split chooses the page of each part: a part ends where the next
   * row or piece of a row no longer fits on its page. The pages only place
   * the parts; they do not choose again. The break says so: an element in
   * the flow goes to the next page only when it does not fit on this one,
   * and a part would be checked again by that rule.
   * Checking again would be wrong: the shape of a part is made for its
   * page. The cut takes away the padding, border and margins on the cut
   * side, because the piece starts a page there. Such a piece is smaller
   * than the content it comes from, and it could fit under the part before
   * it only because of that, though the content does not fit there uncut.
   * Errors of the split are not mended here: each piece is checked in the
   * window of its own part as the split goes on, and the Validator reports
   * a page whose content does not fit on its sheet.
   * Tables and grids put their parts on pages only here. A part may come
   * with elements that belong to its page, such as the signposts of a
   * table part (see _addSignpostsToParts in table.js): the break goes
   * before all of them.
   *
   * @param {Array<HTMLElement|HTMLElement[]>} parts - the parts after the
   *   first one, each an element or the elements of its page in order
   * @returns {HTMLElement[]}
   */
  _putEachPartOnNewPage(parts) {
    // * An element split inside another one, such as a table in a grid
    // * cell (see split), gets no page breaks: the element it stands in is
    // * cut too, and each piece of it starts a part of its own on a new
    // * page. A break of the inner element at the start of such a piece
    // * would start one more page, and leave the page before it empty.
    if (this._splitIsNested) {
      return parts.flat();
    }
    return parts.flatMap(part => [this._node.createForcedPageBreak(), ...[part].flat()]);
  }

  // ===== Numbers of the rows in the parts =====

  /**
   * Remembers the place of each element among its siblings before the
   * split: its number (index) and the number of its siblings (count).
   */
  _rememberPlaces(elements) {
    this._currentPlaces ||= new WeakMap();
    const parents = new Set(elements.map(element => element?.parentElement).filter(Boolean));
    parents.forEach(parent => {
      const children = [...parent.children];
      children.forEach((child, index) => this._currentPlaces.set(child, { index, count: children.length }));
    });
  }

  /**
   * Keeps the numbers of the rows among their siblings in the parts, so that
   * the styles that count them work as in the element: a table in two
   * colors by `tr:nth-child(odd)`, a grid by `:nth-child(4n+1)`, a row by
   * `:first-child` or `:last-child`. A part is a new element, and its first
   * row would be counted from 1 there; a row that was not the last one
   * would be the last child of its part.
   * Hidden elements (display: none) are put before the first row of a part
   * and after its last row: the browser counts them among the siblings,
   * and they take no room, so nothing is measured again. Their number keeps
   * the number of the row up to a period: 12 rows of a table (the styles
   * that count by 2, 3, 4, 6 or 12 work), 12 rows of a grid. A row that had
   * siblings before it, or after it, keeps at least one, so that
   * `:first-child` and `:last-child` stay as in the element.
   * A part may be split again: the first part of an element that moves to
   * the next page whole stays where the element stood, and the pages lay it
   * out there again. Its hidden elements are not rows (see getTableEntries
   * and the cells of a grid), and they are counted in the places of its
   * rows (see _rememberPlaces), so they are put again by the same rule.
   *
   * @param {Object} params
   * @param {{ container: HTMLElement, first: HTMLElement, last: HTMLElement }[]} params.parts
   *   each part: the element the rows are in, the first and the last element
   *   of its rows as they were before the split (for a piece of a cut row,
   *   the row it comes from; for a grid, the first and the last cell)
   * @param {number} params.period - the number of elements of the period
   * @param {Function} params.createHidden - makes one hidden element
   */
  _keepNumbersInParts({ parts, period, createHidden }) {
    const count = n => (n > 0 ? (n % period || period) : 0);
    const create = () => {
      const element = createHidden();
      this._DOM.setStyles(element, { display: ['none', 'important'] });
      this._node.markNumberKeeper(element);
      return element;
    };
    parts.forEach(({ container, first, last }) => {
      const firstPlace = this._currentPlaces?.get(first);
      const lastPlace = this._currentPlaces?.get(last);
      [...container.children]
        .filter(child => this._node.isNumberKeeper(child))
        .forEach(child => this._DOM.removeNode(child));
      const before = firstPlace ? count(firstPlace.index) : 0;
      const after = lastPlace ? count(lastPlace.count - 1 - lastPlace.index) : 0;
      if (before) {
        const anchor = container.firstElementChild;
        const hidden = Array.from({ length: before }, create);
        anchor ? this._DOM.insertBefore(anchor, ...hidden) : this._DOM.insertAtEnd(container, ...hidden);
      }
      if (after) {
        this._DOM.insertAtEnd(container, ...Array.from({ length: after }, create));
      }
    });
  }

  // * The row a piece of a cut row comes from, or the row itself.
  _getSourceRow(row) {
    return this._currentPieceSources?.get(row) ?? row;
  }

  /**
   * The row is a piece of a cut row, and the row before it is a piece of
   * the same row: the content of the row goes on from that piece.
   */
  _isRowContinuedFromAbove(rowIndex) {
    const piece = this._currentRows?.[rowIndex];
    const previous = this._currentRows?.[rowIndex - 1];
    const source = piece && this._currentPieceSources?.get(piece);
    return Boolean(source && previous && this._currentPieceSources.get(previous) === source);
  }

  /**
   * Registers the start of a new part at a given row index and immediately
   * advances the split bottom to the window of that part.
   * Keeps splitStartRowIndexes strictly increasing; ignores invalid and
   * duplicate indexes (see resolvePageStartIndex). Row 0 is not added to the
   * starts: the element moves to the next page whole.
   *
   * @returns {number|null} the row where the part starts, or null when the
   *   request is ignored
   */
  _startPartAt(index, splitStartRowIndexes, reason = 'register page start') {
    const rows = this._currentRows || [];
    const start = Paginator.resolvePageStartIndex({
      index,
      rowCount: rows.length,
      lastStart: splitStartRowIndexes.at(-1),
      assert: this._assert,
      debug: this._debug,
    });
    if (start === null) return null;
    // * The start is added before the window is computed: the window of
    // * a part after another part is the room of a whole page
    // * (see _currentFullPartHeight).
    if (start > 0) {
      splitStartRowIndexes.push(start);
      // * Each part counts as a page in the progress of the layout.
      this._node._context?.progress.partStarted();
    }
    if (start === 0 && !splitStartRowIndexes.length) {
      // * Row 0 starts the next page: the element moves there whole, and its
      // * window is the room of the part that moves whole. It is the same
      // * each time row 0 starts the page again (see _getFullRoomForRow).
      this._updateSplitBottom(
        this._getRowTop(rows[0], this._currentElement) + this._getRoomOfPartThatMovesWhole(),
        `${reason} (index=0)`,
      );
      return start;
    }
    this._updateSplitBottom(
      this._getRowTop(rows[start], this._currentElement)
        + this._currentFullPartHeight
        + this._getExtraTopRoomOfPartAt(start),
      start === 0 ? `${reason} (index=0)` : reason,
    );
    return start;
  }

  /**
   * Starts a new part at a given row index (see _startPartAt) and writes the
   * start to the journal.
   */
  _registerPageStartAt(index, splitStartRowIndexes, reason = 'register page start') {
    const start = this._startPartAt(index, splitStartRowIndexes, reason);
    // * The start may move to the next row, or be ignored
    // * (see resolvePageStartIndex): the journal gets the start that is taken.
    if (start > 0) {
      this._record(DECISION.partStartsAtRow, {
        row: this._currentRows[start],
        detail: reason,
        values: { splitBottom: this._currentSplitBottom },
      });
    }
    // * Row 0 starts the next page: the element moves there whole.
    // * The flag is set after the window is computed: the window of the
    // * element that moves whole is the room under the elements that move
    // * with it (see _currentFullPartHeight).
    if (index === 0) {
      this._record(DECISION.elementMovesWhole, {
        row: this._currentRows?.[0],
        detail: reason,
        values: { splitBottom: this._currentSplitBottom },
      });
      this._currentMovedWhole = true;
    }
  }

  _getExtraRoomOfPartThatMovesWhole() {
    return 0;
  }

  _getExtraTopRoomOfPartAt(rowIndex) {
    return 0;
  }

  _getExtraBottomRoomOfRow(rowIndex) {
    return 0;
  }

  /**
   * The room of the first part of the element when it moves to the next
   * page whole: the room under the elements that move with it, and the
   * extra room this part may have (see _getExtraRoomOfPartThatMovesWhole).
   */
  _getRoomOfPartThatMovesWhole() {
    return this._currentFirstFullPartHeight + this._getExtraRoomOfPartThatMovesWhole();
  }

  /**
   * The most room a row can get if it moves on: the room of a part that
   * starts a page (see _currentFullPartHeight). A row that does not fit is
   * moved when it has less room than this, and reduced to this room when it
   * already has it.
   * Row 0 of an element that has already moved to the next page whole
   * starts the page it moved to: moving it again gives it no more room, so
   * its room is the window of that part. Measured as a part after another
   * part, it would get the room of a whole page, which is more than there
   * is under the elements that moved with it.
   * The edges of the part above and below the row may take less or more
   * than the room was counted with (see _getExtraTopRoomOfPartAt and
   * _getExtraBottomRoomOfRow).
   */
  _getFullRoomForRow(rowIndex) {
    const room = rowIndex === 0 && this._currentMovedWhole && !this._currentSplitStarts?.length
      ? this._getRoomOfPartThatMovesWhole()
      : this._currentFullPartHeight + this._getExtraTopRoomOfPartAt(rowIndex);
    return room + this._getExtraBottomRoomOfRow(rowIndex);
  }

  // ===== Set heights taller than a part =====

  /**
   * Fits the set heights of the rows to the room of the parts, before the
   * split. A row, or a cell of it, may have a set height (a height, a
   * minimum height or the attribute height) that makes the row taller than
   * the most room it can get: the room of a part that starts with it
   * (see _getMostRoomOfRow). Such a row cannot be placed as it is: it would
   * be reduced or go past the bottom of its page. So the set height is
   * reduced: the row gets a share of that room (_setHeightPartShare, half
   * of it). A whole part would leave the row alone on its page, with the
   * rows around it pushed away; a share keeps it tall, as its author made
   * it, and lets the rows around it stand on the same page. A row set this
   * tall for its design, with no content, keeps its look and does not
   * vanish. The share is a plain constant, so that no layout has to be
   * computed for it.
   * This is safe for the content: a set height of a cell is only its least
   * height, and content that is taller than the new height makes the row
   * taller by itself; then the row is cut by its content, as any other.
   * Such a row, held by its content above the room of a part, loses its
   * set heights instead: each piece of a cut row is a copy of the row with
   * the same styles, and a set height would hold every piece at that
   * height, also the last, short one. Which of the two holds the row is
   * found by trying: the set heights are reduced first, and a row that is
   * still taller than its room is held by its content.
   * The user is told about each element whose height is changed.
   * The rows are read first and written after, and the rows that are
   * changed are measured once more, so the layout is made twice at most.
   */
  _fitSetHeightsToParts() {
    const rows = this._currentRows || [];
    const changes = [];
    rows.forEach((row, index) => {
      const elements = this._getSetHeightElementsOfRow(row)
        .filter(element => this._node.hasSetHeightValue(element));
      if (!elements.length) return;
      const room = this._getMostRoomOfRow(index);
      const { top, bottom } = this._getRowBounds(row, this._currentElement);
      if (!(bottom - top > room)) return;
      // * The row gets a share of the room (see above).
      const excess = bottom - top - room * this._node._setHeightPartShare;
      changes.push({
        row,
        room,
        elements: elements.map(element => ({
          element,
          height: Math.max(0, (parseFloat(this._DOM.getComputedStyle(element).height) || 0) - excess),
        })),
      });
    });
    if (!changes.length) return;
    changes.forEach(({ elements }) => elements.forEach(({ element, height }) => {
      this._DOM.removeAttribute(element, '[height]');
      this._DOM.setStyles(element, {
        'height': [`${height}px`, 'important'],
        'min-height': ['0', 'important'],
      });
    }));
    // * A row still taller than its room is held by its content: its set
    // * heights are removed (see above).
    const heldByContent = changes.filter(({ row, room }) => {
      const { top, bottom } = this._getRowBounds(row, this._currentElement);
      return bottom - top > room + 0.5;
    });
    heldByContent.forEach(({ elements }) => elements.forEach(({ element }) => {
      this._DOM.setStyles(element, {
        'height': ['auto', 'important'],
        'min-height': ['auto', 'important'],
      });
    }));
    changes.forEach(({ elements }) => elements.forEach(({ element }) => {
      this._node._context?.layoutIssues.report({
        kind: LAYOUT_ISSUE.cellHeightReleased,
        message: SET_HEIGHT_REDUCED_MESSAGE,
        element,
      });
    }));
    this._debug._ && console.log('set heights fitted to the parts', { changes, heldByContent });
  }

  /**
   * The most room a row can get: the room of a part that starts with it on
   * a page, with the edges of that part above and below the row. Row 0
   * starts the part of the element that moves to the next page whole.
   * The last row of the element ends the last part, which may have more or
   * less room (see _getExtraRoomOfLastPartForRow).
   */
  _getMostRoomOfRow(index) {
    const room = index === 0
      ? this._getRoomOfPartThatMovesWhole()
      : this._currentPageFullPartHeight + this._getExtraTopRoomOfPartAt(index);
    return room + this._getExtraBottomRoomOfRow(index) + this._getExtraRoomOfLastPartForRow(index);
  }

  // * Hooks of the element for the set heights: the elements of a row that
  // * may have a set height, and the room the last part gives the row more
  // * than a part with both edges (none by default).
  _getSetHeightElementsOfRow(row) {
    return this._getCellsOfRow(row);
  }

  _getExtraRoomOfLastPartForRow(index) {
    return 0;
  }

  // ===== A row in a small room =====

  /**
   * When the room left is less than the least piece of the row (two lines
   * in each cell, see paginationCalculateRowSplitBudget), the row is not
   * cut there: such a piece would be a small part torn off the row, and it
   * would read as a part cut off too early. This rule is for a piece of
   * the row only. A row that fits in the room whole is not torn: for
   * example a row of an image that fits there reduced by the rules of
   * media (see canReduceBlockIntoSpace). Such a row stays in the room.
   * The slicer is asked for a plan of the whole row in its window (the room
   * up to the bottom of the part, with the edge the part has below the
   * row, tailWindowHeight). The plan is taken only when it has no cut; then
   * the reductions of the plan are applied, and the row is measured again.
   * Otherwise nothing is changed, and the row moves on as before.
   * Asked only for a room smaller than the least piece of the row, that is
   * at most once for a row at the bottom of a page.
   *
   * @returns {boolean} true when the row now fits in the room whole
   */
  _fitRowWholeIntoSmallRoom(evaluation, rowRoom) {
    return this._fitRowStart(evaluation, evaluation.tailWindowHeight, { rowRoom, wholeOnly: true }).fitsWhole;
  }

  // ===== No-hanging rows =====

  // * A no-hanging row (for example, a field label or a heading) introduces
  // * the content after it and must not be separated from that content.
  // * See the no-hanging note in pages.js for the meaning of the rule.
  // * The same for tables and grids. What makes a row no-hanging differs
  // * (_isRowNoHanging): a TR or any of its cells in a table, all the cells
  // * of the row in a grid. The other hooks of the element: _fitRowStart,
  // * _getCellsOfRow, _getIssueElementOfRow.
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
  // *    The slicer is asked only when the window has room for the least
  // *    piece of the row (two lines of text in a grid, _minGridRowContentLines;
  // *    _getMinRowHeight in a table). A smaller window is too little for
  // *    a piece of the row: nothing is cut or reduced into it, not even an
  // *    image. Only a row that fits there whole stays, and it is placed
  // *    before this rule is asked (see _fitRowWholeIntoSmallRoom).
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
  // *    than half of a page under the chain. The space left empty on this page
  // *    is then that space and the height of the no-hanging row that moves.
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
  // * Steps 2 and 3 move no-hanging rows to keep the last of them from
  // * staying alone. Sometimes it would stay alone anyway: on the next page
  // * the row after it would not start under it either, even with step 4
  // * (see _rowStartsUnderMovedNoHangingRow). Then moving it gives nothing
  // * and only costs room: the page it leaves would end with an empty space.
  // * In this case the no-hanging rows do not move: they are laid out as
  // * usual rows, the row after them goes on as usual, and the user is
  // * warned that the no-hanging row may stay alone, as in the last case of
  // * step 4. The usual layout may be the better one: the no-hanging row
  // * stays on this page, where it fits.
  // *
  // * The decision is made before slicing, because slices are sized
  // * for the window they are cut for. If the rows moved after slicing,
  // * the first slice would carry their height on top of a full page,
  // * overflow, and the overflow handler would cut the no-hanging rows off again.
  // *
  // * Returns the index for the split loop to continue from,
  // * or null when the row is sliced as usual.
  // * rowRoom: what the element needs to plan the row in _fitRowStart with
  // * the same room as its cut (a table gives it, a grid builds it itself).
  // * minRowSpace: the least piece of the row (the same as for budget).
  _placeRowAfterNoHangingRows({ evaluation, firstPieceRoom, splitStartRowIndexes, budget, rowRoom, minRowSpace }) {
    const { rowIndex, row } = evaluation;
    const rows = this._currentRows;
    const currentPartStart = this._getPartStartOfRow(rowIndex, splitStartRowIndexes, 0);
    const previousRowIsOnThisPage = rowIndex - 1 >= currentPartStart;
    if (!previousRowIsOnThisPage || !this._isRowNoHanging(rows?.[rowIndex - 1])) {
      return null;
    }

    // * The window has room for the least piece of the row
    // * (insufficientRemainingWindow is not set), see step 1.
    const canAskSlicer = !budget.insufficientRemainingWindow;

    // * 1. The row starts on this page.
    const rowStart = canAskSlicer ? this._fitRowStart(evaluation, firstPieceRoom, { rowRoom }) : null;
    if (rowStart?.startsInWindow) {
      return rowStart.fitsWhole ? rowIndex - 1 : null;
    }

    const keepsSize = this._getCellsOfRow(row).some(cell => this._node.isNoScaleBlock(cell));

    // * The last no-hanging row would stay alone on the next page too:
    // * it does not move (see the note above).
    if (!this._rowStartsUnderMovedNoHangingRow({ evaluation, firstPieceRoom, rowRoom, minRowSpace })) {
      this._reportNoHangingRowMayStayAlone(rowIndex);
      return null;
    }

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
      ? this._fitRowStart(evaluation, firstPieceRoom, { minReductionRatio: 0, isBestWindow: true, rowRoom })
      : null;
    if (reducedRowStart?.startsInWindow) {
      // LEGACY(issue-with-record): the journal got its own record:
      // this._record(DECISION.rowReducedBeyondLimitAfterNoHanging, { row, level: 'warning' });
      this._reportIssue({
        kind: LAYOUT_ISSUE.rowReducedBeyondLimitAfterNoHanging,
        message: `A ${this._elementKind} row after a no-hanging row was reduced beyond the usual limit, so that the no-hanging row does not stay alone on a page.`,
        row,
      });
      // * The loop measures the row again when it fits whole now;
      // * otherwise its first piece fits, and the row is sliced as usual.
      return reducedRowStart.fitsWhole ? rowIndex - 1 : null;
    }
    // * This happens only when the no-hanging rows take almost the whole
    // * page: under them there is no room even for the start of the row
    // * after them. Then nothing better can be done here.
    this._reportNoHangingRowMayStayAlone(rowIndex);
    return null;
  }

  /**
   * Whether moving can keep the last no-hanging row from staying alone:
   * whether the row after it would start under it if the no-hanging row
   * started a part on the next page. That is the most room the row can get
   * under it, as step 3 gives it at last. The row is asked as in step 4,
   * with any reduction of the element it starts with. Only the plan is
   * asked: nothing is reduced.
   * The window of the first piece of a row is the window of its part, from
   * the top of the row, with the room the element adds for the edges there
   * (firstPieceRoom). That room does not depend on where the window ends,
   * so the window under the moved row is firstPieceRoom moved by the
   * difference between the two ends of the window.
   */
  _rowStartsUnderMovedNoHangingRow({ evaluation, firstPieceRoom, rowRoom, minRowSpace }) {
    const noHangingIndex = evaluation.rowIndex - 1;
    const window = firstPieceRoom + this._getSplitBottomOfPartAt(noHangingIndex) - this._currentSplitBottom;
    // * Less room than the least piece of the row: the slicer is not asked
    // * (see step 1).
    if (!(window >= minRowSpace)) {
      return false;
    }
    return this._fitRowStart(evaluation, window, { minReductionRatio: 0, isBestWindow: true, rowRoom, planOnly: true })
      .startsInWindow;
  }

  /**
   * The bottom of the window of a part that would start at the row, as
   * _startPartAt sets it. Row 0 starts the part of the element that moves
   * whole, before any other part has started.
   */
  _getSplitBottomOfPartAt(index) {
    const top = this._getRowTop(this._currentRows[index], this._currentElement);
    if (index === 0 && !this._currentSplitStarts?.length) {
      return top + this._getRoomOfPartThatMovesWhole();
    }
    return top + this._currentPageFullPartHeight + this._getExtraTopRoomOfPartAt(index);
  }

  // * The row after a no-hanging row does not start under it, here or on
  // * the next page: the no-hanging row may stay alone on its page.
  _reportNoHangingRowMayStayAlone(rowIndex) {
    // LEGACY(issue-with-record): the journal got its own record:
    // this._record(DECISION.noHangingRowMayStayAlone, { row: rows[rowIndex - 1], level: 'warning' });
    this._reportIssue({
      kind: LAYOUT_ISSUE.noHangingRowMayStayAlone,
      message: `A no-hanging ${this._elementKind} row may stay alone on a page: the row after it does not fit under it even reduced.`,
      row: this._currentRows[rowIndex - 1],
    });
  }

  _findNoHangingPageStart(rowIndex, splitStartRowIndexes) {
    const rows = this._currentRows;
    if (!Array.isArray(rows) || !(rowIndex > 0)) {
      return null;
    }

    // * The part that ends on this page must keep at least one row.
    // * The one exception is the first part of an element that starts below
    // * the top of a page (its window is shorter than a full page): the
    // * chain may take all its rows, and the whole element moves to the
    // * next page.
    // * An element at the top of a page stays there, and so does an element
    // * that has moved whole once. Moved again, it would meet the same rows
    // * at the top of the next page and move again and again. This happens,
    // * for example, when a chain of no-hanging rows fills almost a whole
    // * page and leaves no room even for the start of the next row. The
    // * no-hanging rows then stay where they are.
    const lastPageStart = splitStartRowIndexes.at(-1);
    const canMoveWholeElement = lastPageStart == null
      && !this._currentMovedWhole
      && this._currentSplitBottom < this._currentFullPartHeight;
    const lowestStart = lastPageStart != null
      ? lastPageStart + 1
      : (canMoveWholeElement ? 0 : 1);

    let start = rowIndex;
    while (start > lowestStart && this._isRowNoHanging(rows[start - 1])) {
      start -= 1;
    }

    if (start === rowIndex) {
      return null;
    }
    // * Every row of the part is no-hanging, so there is no better place for the break.
    if (start > 0 && this._isRowNoHanging(rows[start - 1])) {
      return null;
    }
    return start;
  }

  // ===== Overflow / Scaling =====

  /**
   * Resolves a row that does not fit in the current window and is not cut:
   * the shared helpers decide (see decideRowOverflow), the element acts.
   * The row moves to the next page, or its problematic cells are reduced to
   * the room of a full page and then it moves, or it is left where it is.
   *
   * The branch says why the row is not cut. All branches follow the same
   * rule (decideRowOverflow; for 'splitFailure', decideRowSplitFailure adds
   * a guard for a missing row). The branch names the case in the debug
   * log, and the table acts on 'splitFailure' before the shared rule (see
   * _forwardOverflowFallback in table.js):
   * - 'rowspan': a table row in a group of rows joined by ROWSPAN, which
   *   is not cut;
   * - 'noBreak': a table row that the user does not allow to split;
   * - 'alreadySliced': a piece of a row that is already cut, and still
   *   does not fit in the window of its own part;
   * - 'splitFailure': the cut of the row gave no pieces;
   * - 'metricsMissing': a grid row whose cells give no line height to plan
   *   a cut with.
   *
   * @param {Object} params
   * @param {number} params.rowIndex
   * @param {HTMLElement|HTMLElement[]} params.row
   * @param {number} [params.availableRowHeight] - the room left for the row
   *   in the current window. When it is not given, the row is always reduced
   *   to the room of a full page.
   * @param {number} [params.fullPageHeight] - the most room the row can get
   *   (see _getFullRoomForRow)
   * @param {number[]} params.splitStartRowIndexes
   * @param {string} params.reasonTail - the reason for moving the row
   * @param {string} params.reasonFull - the reason for reducing the row
   * @param {string} params.branch - see the legend above
   * @returns {number} the index for the split loop to continue from
   */
  _forwardOverflowFallback({
    rowIndex,
    row,
    availableRowHeight,
    fullPageHeight = this._getFullRoomForRow(rowIndex),
    splitStartRowIndexes,
    reasonTail,
    reasonFull,
    branch,
  }) {
    const decisionInput = {
      ownerLabel: `${this._elementKind}:${branch}`,
      rowIndex,
      row,
      availableRowHeight,
      fullPageHeight,
      reasonFull,
      debug: this._debug,
    };

    if (this._debug._) {
      console.log(
        `%c[${this._elementKind}.overflow] branch=${branch} rowIndex=${rowIndex} tail=${availableRowHeight} full=${fullPageHeight}`,
        'color:orange; font-weight:bold',
        { reasonTail, reasonFull, row }
      );
    }

    const action = branch === 'splitFailure'
      ? this._node.decideRowSplitFailure(decisionInput)
      : this._node.decideRowOverflow(decisionInput);

    if (action === ROW_OVERFLOW_ACTION.moveRow) {
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, reasonTail);
      return rowIndex - 1;
    }
    if (action === ROW_OVERFLOW_ACTION.reduceRowAndMove) {
      // * The row is reduced only when its window is not smaller than the
      // * room of a part that starts a page (see decideRowOverflow): moving
      // * the row to a new part gives it no more room. Usually the row starts
      // * its part. It may also stand under other rows: the first part of
      // * a table at the top of a page has no signpost above it, so under
      // * a first row shorter than a signpost there is still as much room
      // * as in a new part (test 2310 table_reduced_under_first_row).
      // * In both cases the problematic cells are reduced to the room of
      // * a new part, and the row is checked again in the same window
      // * (rowIndex - 1). The rows after it follow it as usual: a TFOOT that
      // * does not fit under it is kept with it (see _keepTfootWithLastRow
      // * in table.js).
      // * Only the cells that go past the room are reduced.
      this._scaleProblematicCellsToHeight(row, fullPageHeight);
      // LEGACY(reduce-in-place): a part was registered at the row. As the row
      // already starts its part, the start went to the row after it, and
      // that row started a new part, even when it was a TFOOT that must not
      // be left alone.
      // this._registerPageStartAt(rowIndex, splitStartRowIndexes, reasonFull);
      return rowIndex - 1;
    }
    // * The row was reduced to the room of a page and still does not fit in
    // * it (keepRow): its content cannot be reduced, for example a cell with
    // * a set height. It stays where it is and goes past the bottom of its
    // * page. This is a problem of the HTML, and the user is told what it is:
    // * the validator finds the overflow of the page, and the two issues
    // * become one (see CAUSES_OF_OVERFLOW in layoutIssues.js).
    // * Without a row (a guard of decideRowSplitFailure) there is nothing to
    // * tell about the HTML.
    if (action === ROW_OVERFLOW_ACTION.keepRow && row) {
      this._reportIssue({
        kind: LAYOUT_ISSUE.rowTallerThanPageKept,
        message: `A ${this._elementKind} row is taller than a page and could not be reduced to fit it, so it goes past the bottom of the page.`,
        row,
        values: { availableRowHeight, fullPageHeight },
      });
    }
    return rowIndex;
  }

  // ===== Placement of the pieces of a cut row =====

  _placeRowPieces({
    evaluation,
    newRows,
    insufficientRemainingWindow,
    isFirstPartEmptyInAnyTD,
    needsScalingInFullPage,
    splitStartRowIndexes,
  }) {
    // * The row is cut, and its pieces stand in its place. The first piece
    // * stays at the bottom of the current window only when the slicer
    // * planned it for that window and it has content in every cell; then
    // * the second piece starts the next part. Otherwise the first piece
    // * starts the next part (see decideRowSlicesPlacement), in one of two
    // * cases:
    // * - the window had less room than the least piece of the row
    // *   (insufficientRemainingWindow), so the slicer planned the first
    // *   piece for the room of a new part;
    // * - the first piece is empty in some cell: that cell starts with
    // *   a block that does not fit in the window.
    // * Returns the index for the split loop to continue from.
    const { rowIndex } = evaluation;
    const firstSlice = newRows[0];

    if (!firstSlice) {
      // * A guard: the cut always gives a first piece. Without it, the row
      // * moves to the next part, where it is measured again.
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, 'Row split produced empty first slice');
      return rowIndex - 1;
    }

    const { top: firstSliceTop, bottom: firstSliceBottom } = this._getRowBounds(firstSlice, this._currentElement);
    const placement = this._node.decideRowSlicesPlacement({
      firstSliceTop,
      firstSliceBottom,
      insufficientRemainingWindow,
      isFirstPartEmptyInAnyTD,
      // * The part ends inside the row, below its first piece.
      pageBottom: this._currentSplitBottom + this._getExtraBottomRoomOfRow(rowIndex),
    });

    if (placement.placeOnCurrentPage) {
      // * Scale only the first slice to fit the remaining page space, when it
      // * goes past the bottom of the window. The decision is taken from the
      // * exact bounds of the piece, as every row is checked against its
      // * window (see paginationBuildRowEvaluationContext); the reduction of
      // * the cells is asked only to reduce.
      if (placement.exceedsWindow && placement.remainingWindowSpace > 0) {
        this._debug._ && console.log('⚖️ scaleProblematicCellsToHeight');
        this._scaleProblematicCellsToHeight(firstSlice, placement.remainingWindowSpace);
      }
      this._registerPageStartAt(rowIndex + 1, splitStartRowIndexes, 'Row split — next slice starts new page');
      // * The first piece is placed: it is not checked again. The split goes
      // * on with the second piece, which starts the next part.
      return rowIndex;
    } else {
      // * The first piece starts the next part (see the two cases above).
      // * When the slicer found a block taller than the room of a new part
      // * (needsScalingInFullPage), the first piece is reduced to that room.
      if (needsScalingInFullPage) {
        const fullPageHeight = this._getFullRoomForRow(rowIndex);
        this._debug._ && console.log('⚖️ scaleProblematicCellsToHeight');
        const scaled = this._scaleProblematicCellsToHeight(firstSlice, fullPageHeight);
        this._node.paginationReportFullPageScaling({ scaled, payload: { row: firstSlice, targetHeight: fullPageHeight } });
      }
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, 'Empty first part — move row to next page');
    }

    // * The first piece moves to the next part: it is checked again, in the
    // * window of that part.
    return rowIndex - 1;
  }

  /**
   * Acts on the result of the cut of a row (see classifyRowSplitResult):
   * - the row is cut: its pieces take its place (see _replaceRowWithPieces)
   *   and are placed (see _placeRowPieces);
   * - the row is not cut, but the slicer reduced it so that it fits: the
   *   split loop measures it again;
   * - the row is not cut: it moves or is reduced (see
   *   _forwardOverflowFallback, branch 'splitFailure').
   *
   * @returns {number} the index for the split loop to continue from
   */
  _applyRowSplitResult({
    evaluation,
    splitResult,
    insufficientRemainingWindow,
    splitStartRowIndexes,
    extraCapacity,
    reasonTail,
    reasonFull,
  }) {
    const { rowIndex, row } = evaluation;
    const outcome = this._node.classifyRowSplitResult({ evaluation, splitResult });
    if (outcome === ROW_SPLIT_OUTCOME.cut) {
      const { newRows } = splitResult;
      this._replaceRowWithPieces({ evaluation, newRows, extraCapacity });
      this._currentPieceSources ||= new WeakMap();
      newRows.forEach(piece => this._currentPieceSources.set(piece, row));
      return this._placeRowPieces({
        evaluation,
        newRows,
        insufficientRemainingWindow,
        isFirstPartEmptyInAnyTD: splitResult.isFirstPartEmptyInAnyTD,
        needsScalingInFullPage: splitResult.needsScalingInFullPage,
        splitStartRowIndexes,
      });
    }
    if (outcome === ROW_SPLIT_OUTCOME.fitsAfterReduction) {
      // * Roll back the index so that the split loop measures the row again.
      return rowIndex - 1;
    }
    return this._forwardOverflowFallback({
      rowIndex,
      row,
      availableRowHeight: evaluation.tailWindowHeight,
      splitStartRowIndexes,
      reasonTail,
      reasonFull,
      branch: 'splitFailure',
    });
  }
}
