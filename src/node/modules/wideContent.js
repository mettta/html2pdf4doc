// ♻️ wideContent

import { debugFor } from '../utils/debugFor.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';
const _isDebug = debugFor('wideContent');

// * Content that goes past the right edge of the printed area is cut there in
// * print. Worse, Chrome makes the page wider to hold it and prints the whole
// * document smaller, every page of it, while the root of the layout stays
// * in the middle of the wider page, so about half of what goes past the
// * edge is still cut. So such content is found before the layout, once.
// * See docs/developer/LAYOUT.md, "Content wider than the page".

const WIDE_MESSAGE = 'An element is wider than the printed page. In print, what goes past the right edge of the page is cut, and the browser may print all pages smaller to hold it.';

/**
 * Finds the content that goes past the right edge of the printed area, and
 * tells the user about each such element.
 *
 * Two kinds of elements are found:
 * - an element whose own box goes past the edge, such as a wide table, a
 *   grid with columns of set widths, or a block with a minimum width. Only
 *   the outermost of them is taken: a wide row of a wide table is a part of
 *   the table;
 * - an element whose box fits, but whose text goes past the edge, such as a
 *   paragraph with a word longer than the line. Its scrollWidth is wider
 *   than its box, and no element in it is wide: the text is its own.
 *   The parents of a wide element have a wide scrollWidth too, and are not
 *   taken. So a table that scrolls in a wrapper with overflow: auto is
 *   found as the table, not as the wrapper.
 * An atomic element, such as an image, that is itself wider than the page
 * is not reported: the layout reduces it to the width of the page (see
 * _fitWideAtomicElements in pages.js). One that is only moved past the edge,
 * such as a block shifted by a transform, stays there, and is reported.
 * The content of a shadow root is drawn as the content of its host, and it
 * is reported as the host: it cannot be changed from the document, but it
 * is cut in print all the same.
 *
 * All positions are read in one pass, with nothing written between them,
 * so the browser lays out the document once for all of them. The styles
 * are read only for the few elements found.
 *
 * Runs before the pages are calculated.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @param {Object} context
 * @param {number} context.width - the width of the printed area
 * @returns {Element[]} the elements wider than the page
 */
export function findWideContent(root, { width }) {
  const rootLeft = this._DOM.getElementBCR(root).left;
  // * One pixel is a rounding of the layout, as in _fitWideAtomicElements.
  const limit = rootLeft + width + 1;

  const boxWide = [];
  const contentWide = new Set();
  // * The elements come in the order of the document, so a parent comes
  // * before its children.
  [...this._DOM.getAll('*', root)].forEach(element => {
    const box = this._DOM.getElementBCR(element);
    if (box.right > limit) {
      boxWide.push(element);
      contentWide.add(element);
      return;
    }
    // * scrollWidth is rounded to a whole pixel, and the limit has a pixel
    // * for that. Without an overflow, scrollWidth is the width inside the
    // * borders, and it stays inside the box.
    if (box.left + element.scrollWidth > limit) {
      contentWide.add(element);
    }
  });

  // * A grid is as wide as its parent, and its columns may go past its own
  // * box: then its items are wide, and the grid itself is the wide element.
  const lifted = [...new Set(boxWide.map(element => {
    const parent = this._DOM.getParentNode(element);
    return parent !== root && this.isGrid(parent) ? parent : element;
  }))];
  const outermostBoxes = lifted.filter(element => !lifted.some(outer => outer !== element && outer.contains(element)));
  const textSources = [...contentWide].filter(element => (
    !boxWide.includes(element)
    && !boxWide.some(wide => element.contains(wide))
    && ![...this._DOM.getChildren(element)].some(child => contentWide.has(child))
  ));

  const wide = [...outermostBoxes, ...textSources]
    .filter(element => !_isLeftOutOnPurpose.call(this, element, root))
    .filter(element => !(this.getAtomicType(element) && this._DOM.getElementBCR(element).width > width + 1));

  wide.forEach(element => {
    const overflow = Math.ceil(Math.max(
      this._DOM.getElementBCR(element).right,
      this._DOM.getElementBCR(element).left + element.scrollWidth,
    ) - limit + 1);
    // * A problem of the HTML: the user is told, and the journal has it (see
    // * LayoutIssues.report).
    this._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.contentWiderThanPage,
      message: WIDE_MESSAGE,
      element,
      record: { values: { overflow } },
    });
  });
  _isDebug(this) && wide.length && console.log('content wider than the page', wide);
  return wide;
}

// * Whether the document itself keeps the element out of the page on
// * purpose, so that it is not a problem of the print: the element or one of
// * its parents is out of the flow, such as a badge positioned absolutely
// * past the edge, or a parent clips what goes past its box
// * (overflow: hidden or clip). A parent that scrolls (overflow: auto or
// * scroll) does not count: it cannot be scrolled on paper, so what is out
// * of its box is lost in print.
function _isLeftOutOnPurpose(element, root) {
  for (let current = element; current && current !== root; current = this._DOM.getParentNode(current)) {
    if (this.shouldSkipFlowElement(current, { context: 'findWideContent' })) {
      return true;
    }
    if (current !== element && ['hidden', 'clip'].includes(this._DOM.getComputedStyle(current).overflowX)) {
      return true;
    }
  }
  return false;
}
