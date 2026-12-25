// 🚧 unsupported cases

import { debugFor } from '../utils/debugFor.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';
const _isDebug = debugFor('unsupported');

// * Cases that the library cannot lay out on pages yet.
// * An element of such a case is replaced with a short note before the pages
// * are calculated, so that the rest of the document is still laid out,
// * and the reader sees that something is missing and why.
// * The list of cases is also in docs/UNSUPPORTED.md.
// * When a case becomes supported, it is removed from this list,
// * and its tests are changed to check the real layout.
// *
// * A case may be supported in part. Then `isSupported` tells which elements
// * can be laid out, and `prepareSupported` prepares them for that;
// * only the other elements are replaced with the note.
const UNSUPPORTED_CASES = [
  {
    // * A table in a cell of another table.
    // * The nested table is not split: the outer table is split with the same
    // * splitter object, and the state of a split is kept in that object,
    // * so splitting the nested table would break the outer split.
    // * This is the only reason: cutting a cell between the parts of a nested
    // * table works, as it does for a table in a grid cell (a grid is split
    // * by another object).
    // * A nested table that fits on a page, if needed reduced no more than
    // * the text stays readable (_readableTableScale in node.js),
    // * is kept as a block that cannot be split. Like an image, it then moves
    // * to the next page or is reduced to fit (see canReduceBlockIntoSpace).
    // * Only a longer nested table is replaced. The page height is used here,
    // * not the exact space of the cell on a page, so a table close to the
    // * limit may be reduced a little more than the limit.
    selector: 'td table, th table',
    message: 'A long table inside a table cell is not supported yet.',
    isSupported(element, { fullPageHeight }) {
      const height = this._DOM.getElementOffsetHeight(element);
      return height * this._readableTableScale <= fullPageHeight;
    },
    prepareSupported(element) {
      this.markNoBreak(element);
    },
  },
];

/**
 * Replaces the elements of unsupported cases with a note.
 * Elements inside an element that is already handled (replaced, or kept
 * as a block that cannot be split) are skipped: they go with it.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @param {Object} context
 * @param {number} context.fullPageHeight - the height of the content of a page
 * @returns {Element[]} the notes that were inserted
 */
export function replaceUnsupportedElements(root, { fullPageHeight }) {
  const notes = [];
  UNSUPPORTED_CASES.forEach(({ selector, message, isSupported, prepareSupported }) => {
    const handled = [];
    this._DOM.getAll(selector, root).forEach(element => {
      if (!root.contains(element) || handled.some(outer => outer.contains(element))) return;
      handled.push(element);
      if (isSupported && isSupported.call(this, element, { fullPageHeight })) {
        prepareSupported?.call(this, element);
        return;
      }
      const note = this.createUnsupportedNote(message);
      this._DOM.insertBefore(element, note);
      this._DOM.removeNode(element);
      notes.push(note);
      reportReplacedElement.call(this, note, message);
      // LEGACY(issue-with-record): console.warn(`[HTML2PDF4DOC] ${message} The element is replaced with a note.`, element);
    });
  });
  _isDebug(this) && notes.length && console.log('replaced unsupported elements', notes);
  return notes;
}

const NESTED_GRID_MESSAGE = 'A long grid inside a grid is not supported yet.';

/**
 * Handles the grids inside a grid, before the outer grid is split.
 *
 * A grid inside a cell of another grid, at any depth (for example in
 * a table in a cell), is not split: the outer grid is split with the same
 * splitter object, and the state of a split is kept in that object, so
 * splitting the inner grid would break the outer split. This is the rule
 * of a table inside a table cell (see UNSUPPORTED_CASES above), and it is
 * applied in the same way: an inner grid that fits on a page, if needed
 * reduced no more than its text stays readable, is kept as a block that
 * cannot be split (like an image, it moves to the next page or is reduced
 * to fit, see getAtomicType); a longer one is replaced with a note.
 * A grid has no selector, it is found by its style, so the grids are looked
 * for only inside a grid that is split, not in the whole document.
 * A grid that is itself an item of the outer grid is a cell: it is handled
 * by the cut of its row (see isSplitIntoParts), not here.
 *
 * @this {Node}
 * @param {Element} grid - the outer grid
 * @param {Object} context
 * @param {number} context.fullPageHeight - the height of the content of a page
 * @returns {Element[]} the notes that were inserted
 */
export function handleNestedGrids(grid, { fullPageHeight }) {
  const notes = [];
  const handled = [];
  [...this._DOM.getAll('*', grid)].forEach(element => {
    if (this._DOM.getParentNode(element) === grid) return;
    if (handled.some(outer => outer.contains(element))) return;
    // * Any grid: the grid splitter starts a new split for it, even when it
    // * then keeps it whole (see isGrid).
    if (!this.isGrid(element)) return;
    handled.push(element);
    const height = this._DOM.getElementOffsetHeight(element);
    if (height * this._readableTableScale <= fullPageHeight) {
      this.markNoBreak(element);
      return;
    }
    const note = this.createUnsupportedNote(NESTED_GRID_MESSAGE);
    this._DOM.insertBefore(element, note);
    this._DOM.removeNode(element);
    notes.push(note);
    reportReplacedElement.call(this, note, NESTED_GRID_MESSAGE);
    // LEGACY(issue-with-record): console.warn(`[HTML2PDF4DOC] ${NESTED_GRID_MESSAGE} The element is replaced with a note.`, element);
  });
  _isDebug(this) && notes.length && console.log('replaced nested grids', notes);
  return notes;
}

const TALL_CELL_MESSAGE = 'A cell of a table or a grid is set taller than a page. Its set height is removed, and its content is laid out as usual.';

/**
 * Removes the set height of each cell that is set taller than a page.
 *
 * A row or a cell of a table, or an item of a grid (isStructureCell), with
 * a height or a minimum height that is taller than a page cannot be placed:
 * a row is cut between pages by the content of its cells, and a set height
 * keeps a cell tall on every page. Such a height has no meaning in a
 * printed document, and a part of a structure cannot be reduced on its own.
 * So the set height is removed, with a warning in the browser console, and
 * the content of the cell is laid out as usual. A cell that is tall because
 * of its content is not changed.
 * Runs before the pages are calculated.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @param {Object} context
 * @param {number} context.fullPageHeight - the height of the content of a page
 * @returns {Element[]} the cells whose height was removed
 */
export function releaseTallCells(root, { fullPageHeight }) {
  // * The height is checked first: it is the cheapest check, and few
  // * elements are taller than a page.
  // * The rows and cells of a table and the items of a grid are not changed
  // * here: their splitters reduce such a height to the room of a part,
  // * which they know exactly, and keep the row as tall as a page allows
  // * (see _fitSetHeightsToParts in rowSplitter.js). What is left here is
  // * a structure that no splitter handles, such as an element with the
  // * display of a table cell outside a table.
  // LEGACY(set-height-to-part): every structure cell taller than a page lost
  // its set height here, also in tables and grids:
  // const cells = [...this._DOM.getAll('*', root)].filter(element => (
  //   this._DOM.getElementOffsetHeight(element) > fullPageHeight
  //   && this.isStructureCell(element)
  //   && (this._DOM.hasAttribute(element, 'height')
  //     || ['height', 'min-height'].some(property => /[1-9]/.test(this.getStyleValue(element, property))))
  // ));
  const cells = [...this._DOM.getAll('*', root)].filter(element => (
    this._DOM.getElementOffsetHeight(element) > fullPageHeight
    && this.isStructureCell(element)
    && !element.closest('table')
    && !this.isGrid(this._DOM.getParentNode(element))
    && this.hasSetHeightValue(element)
  ));
  cells.forEach(cell => {
    this._DOM.removeAttribute(cell, '[height]');
    this._DOM.setStyles(cell, {
      'height': ['auto', 'important'],
      'min-height': ['auto', 'important'],
    });
    // * A problem of the HTML: the user is told, and the journal has it (see
    // * LayoutIssues.report).
    this._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.cellHeightReleased,
      message: TALL_CELL_MESSAGE,
      element: cell,
    });
    // LEGACY(issue-with-record): console.warn(`[HTML2PDF4DOC] ${TALL_CELL_MESSAGE}`, cell);
  });
  _isDebug(this) && cells.length && console.log('released tall cells', cells);
  return cells;
}

const UNREDUCED_MESSAGE = 'An element that cannot be reduced to fit the page is not supported yet.';

/**
 * Checks that a reduced element takes no more height in the layout than it
 * was reduced to, and replaces the element with a note when it does.
 *
 * An element is reduced with a CSS transform, which changes only how it is
 * drawn, inside a wrapper of the reduced height that holds its place in the
 * layout (see fitElementWithinHeight). If the styles of the document still
 * keep that place taller, the element cannot be placed on the page, and the
 * page would overflow. The note takes the place of the element inside the
 * wrapper, so the wrapper stays where the layout expects it, and the wrapper
 * loses its set height to take only the height of the note.
 * A difference of one pixel is a rounding of the layout, not a failure.
 *
 * @this {Node}
 * @param {Object} params
 * @param {Element} params.element - the reduced element
 * @param {Element} params.place - the element that holds its place in the layout
 * @param {number} params.height - the height the element was reduced to
 * @returns {Element|null} the note, or null when the place has the right height
 */
export function replaceUnreducedElement({ element, place, height }) {
  if (this._DOM.getElementOffsetHeight(place) <= height + 1) return null;
  const note = this.createUnsupportedNote(UNREDUCED_MESSAGE);
  this._DOM.insertBefore(element, note);
  this._DOM.removeNode(element);
  this._DOM.setStyles(place, { height: 'auto' });
  // TODO(layout-issues-system): a media element of any place, not only of
  // tables and grids.
  // LEGACY(issue-with-record): console.warn(`[HTML2PDF4DOC] ${UNREDUCED_MESSAGE} The element is replaced with a note.`, element);
  reportReplacedElement.call(this, note, UNREDUCED_MESSAGE);
  return note;
}

/**
 * Tells the user that an element of an unsupported case is replaced with
 * a note, and writes it to the journal (see LayoutIssues.report). The note
 * is the element of the issue: the element itself is no longer in the page.
 *
 * @this {Node}
 * @param {Element} note
 * @param {string} message
 */
function reportReplacedElement(note, message) {
  this._context?.layoutIssues.report({
    kind: LAYOUT_ISSUE.unsupportedElementReplaced,
    message: `${message} The element is replaced with a note.`,
    element: note,
  });
}

/**
 * @this {Node}
 * @param {string} message
 */
export function createUnsupportedNote(message) {
  const note = this.create(this._selector.unsupported, message);
  this.markNoBreak(note);
  return note;
}
