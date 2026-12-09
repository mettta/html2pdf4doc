import * as Logging from '../../utils/logging.js';
import * as Paginator from './structuredElementPaginator.js';
import { DECISION } from '../../journal/decisions.js';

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
 * parts and writes the journal of decisions. A subclass defines:
 * - _getRowTop(row, element): the top of a row in the coordinates of the
 *   element (a table row is a TR, a grid row is an array of cells).
 */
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
    // * The room of a part that starts a page: for a part after another part,
    // * and for the element that moves to the next page whole
    // * (see _currentFullPartHeight).
    this._currentPageFullPartHeight = undefined;
    this._currentFirstFullPartHeight = undefined;
    // * The labels of the rows in the journal of decisions: "row-N" for the
    // * N-th row, "row-N/K" for the K-th piece of a cut row.
    this._currentRowLabels = undefined;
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
    }
    this._updateSplitBottom(rows[start], start === 0 ? `${reason} (index=0)` : reason);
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
}
