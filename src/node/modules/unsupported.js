// 🚧 unsupported cases

import { debugFor } from '../utils/debugFor.js';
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
    // * the text stays readable (readableScale in _blockReductionParams),
    // * is kept as a block that cannot be split. Like an image, it then moves
    // * to the next page or is reduced to fit (see canReduceBlockIntoSpace).
    // * Only a longer nested table is replaced. The page height is used here,
    // * not the exact space of the cell on a page, so a table close to the
    // * limit may be reduced a little more than the limit.
    selector: 'td table, th table',
    message: 'A long table inside a table cell is not supported yet.',
    isSupported(element, { fullPageHeight }) {
      const height = this._DOM.getElementOffsetHeight(element);
      return height * this._blockReductionParams.unsplitTable.readableScale <= fullPageHeight;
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
      console.warn(`[HTML2PDF4DOC] ${message} The element is replaced with a note.`, element);
    });
  });
  _isDebug(this) && notes.length && console.log('replaced unsupported elements', notes);
  return notes;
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
