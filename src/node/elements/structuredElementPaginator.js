// Element-level pagination helpers reused by Table and Grid splitters.
//
// The element (a table, a grid) keeps its own state: the bottom of the window
// of the current part (splitBottom) and the indexes of the rows where new
// parts start. These functions take that state as data and return a decision;
// the element changes its state itself.

/**
 * 🤖 Log a change of the split bottom (the bottom of the window of the current
 * part, in the coordinates of the element) with the reason for it.
 *
 * @param {Object} params
 * @param {string} params.label - the element, for the log ('table', 'grid')
 * @param {number} [params.previous] - the split bottom before the change
 * @param {number} params.next - the new split bottom
 * @param {number|HTMLElement|HTMLElement[]} params.source - what the new
 *   bottom is computed from: a number, a table row, or a grid row
 *   (an array of cells)
 * @param {string} [params.message] - the reason for the change
 * @param {number[]} [params.splitBottomLog] - the log of all split bottoms of
 *   the element, for the debug output
 * @param {Object} [params.debug] - the debug flags of the element
 */
export function logSplitBottomUpdate({
  label,
  previous,
  next,
  source,
  message = 'unknown case',
  splitBottomLog = null,
  debug,
}) {
  if (debug && debug._) {
    console.log(
      `%c♻️ [${label || '👤 [paginator.label] element'}] update splitBottom (with ${source}) \n • ${message}`,
      'color: green; font-weight: bold',
      '\n', (previous ? previous : '•••'), '->', next,
      splitBottomLog ? `\n log: ${splitBottomLog}` : ''
    );
  }
}

/**
 * 🤖 Decide where a new part starts when the split asks for a part to start
 * at a row, keeping the starts of the parts strictly increasing.
 *
 * Returns:
 * - 0 when the row is the first one: nothing of the element stays on the
 *   current page, and the element moves to the next page whole. This start
 *   is not added to the list of starts (the element still has one part);
 * - the index of the row where the next part starts, when the part is added;
 * - null when the request is ignored (an invalid index, no rows, or a start
 *   past the last row).
 *
 * The index is kept between 1 and the last row, and above the start of the
 * previous part.
 *
 * @param {Object} params
 * @param {number} params.index - the row the split asks to start a part at
 * @param {number} params.rowCount - the number of rows
 * @param {number} [params.lastStart] - the start of the previous part
 * @param {boolean} [params.assert] - whether to assert the input
 * @param {Object} [params.debug] - the debug flags of the element
 * @returns {number|null}
 */
export function resolvePageStartIndex({ index, rowCount, lastStart, assert = false, debug }) {
  const isInt = Number.isInteger(index);
  assert && console.assert(isInt, `registerPageStartAt: index must be an integer, got: ${index}`);
  if (!isInt) return null;

  assert && console.assert(rowCount > 0, `registerPageStartAt: no rows to register`);
  if (rowCount === 0) return null;

  if (index === 0) {
    debug && debug._ && console.log(`%c 📍 Row #0 forced to next page (no short first fragment)`, 'color:green; font-weight:bold');
    return 0;
  }

  let idx = Math.max(1, Math.min(index, rowCount - 1));
  if (lastStart != null && idx <= lastStart) {
    idx = lastStart + 1;
  }

  if (idx >= rowCount) {
    // * The handling of a row that does not fit always replays the same row
    // * after it changes the window: it returns rowIndex - 1, the split loop
    // * immediately does index++, and that lands the row back on the next
    // * iteration with the updated splitBottom.
    // * Until the tail has truly moved to the next part, the different branches
    // * keep issuing the very same targetIndex, so the final call sometimes tries
    // * to “advance” past the end of rows. The guard (and early return) doesn’t signal a bug -
    // * it just cancels that redundant request so the source table never ends up empty
    // * and we never reuse a split marker beyond rows.length.
    debug && debug._ && console.warn(`registerPageStartAt return: computed index (${idx}) >= rowsLen (${rowCount})`,
      'Last split index should not equal rows.length, or the original table will be empty.'
    );
    return null;
  }

  debug && debug._ && console.log(`%c 📍 Row # ${idx} registered as page start`, 'color:green; font-weight:bold');
  return idx;
}

/**
 * The start of the part that holds a row: the last start at or above the
 * row, or fallback when the row is in the first part.
 *
 * It is written for the checks that need the part of a row (is the row the
 * first one of its part, is the row before it on the same page), which
 * took the last start in the list. That is wrong when a row is checked
 * again after the start of the next part is already in the list. It
 * happened when the first piece of a cut row was checked again; that is no
 * longer done. It may still happen when a start is asked at a row that
 * already starts a part: the start moves to the next row (see
 * resolvePageStartIndex), and the row is checked again.
 * On the test cases and demos, the result is always the last start in the
 * list. The function is kept as the safe way to find the part of a row.
 *
 * @param {Object} params
 * @param {number} params.rowIndex - the row
 * @param {number[]} params.starts - the starts of the parts, increasing
 * @param {*} [params.fallback] - the result for a row in the first part
 * @returns {number|*}
 */
export function getPartStartOfRow({ rowIndex, starts, fallback }) {
  return starts.findLast(start => start <= rowIndex) ?? fallback;
}
