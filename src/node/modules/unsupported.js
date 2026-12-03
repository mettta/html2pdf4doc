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
const UNSUPPORTED_CASES = [
  {
    // * A table in a cell of another table. The outer table is split with
    // * the same splitter object as the nested one, and the state of the split
    // * is kept in that object, so the nested split breaks the outer one.
    // * Splitting the nested table together with the row it is in is not
    // * implemented either.
    selector: 'td table, th table',
    message: 'A table inside a table cell is not supported yet.',
  },
];

/**
 * Replaces the elements of unsupported cases with a note.
 * An element inside an element that is already replaced is skipped.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @returns {Element[]} the notes that were inserted
 */
export function replaceUnsupportedElements(root) {
  const notes = [];
  UNSUPPORTED_CASES.forEach(({ selector, message }) => {
    this._DOM.getAll(selector, root).forEach(element => {
      if (!root.contains(element)) return;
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
