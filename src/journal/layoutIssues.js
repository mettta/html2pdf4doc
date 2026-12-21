// The issues of the layout: the cases where the library has to give a
// result worse than it planned, such as content that goes past the bottom
// of a page, or a table part reduced to keep its signpost on the page.
//
// A user, such as StrictDoc, can collect these cases in two ways:
// - listen to the LAYOUT_ISSUE_EVENT on the document: it is sent once for
//   each issue, when the layout is finished, with the issue in `detail`;
// - read the list of the issues after the layout (see getLayoutIssues in
//   index.js).
// The same idea as the resource issues of the preprocess step
// (html2pdf4doc:resource-issue in preprocess.js).
//
// Each issue is also written to the console with console.warn when it is
// found, in every mode, so that it is seen without a listener.
//
// The issues are sent at the end, not when they are found, because the page
// of an element is known only when all pages are laid out.

export const LAYOUT_ISSUE_EVENT = 'html2pdf4doc:layout-issue';

// * The kinds of the issues. The values are the names themselves, so that an
// * issue reads by itself.
export const LAYOUT_ISSUE = Object.freeze({
  // * The content goes past the bottom of a page (see validator.js).
  pageOverflow: 'pageOverflow',
  // * A table part with its bottom signpost came out taller than planned by
  // * more than the base font size, and the part was reduced to keep the
  // * signpost on its page (see _fitTablePartAboveBottomSignpost in pages.js).
  tablePartReducedForSignpost: 'tablePartReducedForSignpost',
  // * The same, but the part could not be reduced: the signpost does not fit
  // * on the page of the part.
  bottomSignpostDoesNotFit: 'bottomSignpostDoesNotFit',
  // * Tables and grids: the row after a no-hanging row, such as a title, is
  // * reduced beyond the usual limit, so that the no-hanging row does not stay
  // * alone at the bottom of its page (see _placeRowAfterNoHangingRows in
  // * rowSplitter.js).
  rowReducedBeyondLimitAfterNoHanging: 'rowReducedBeyondLimitAfterNoHanging',
  // * Tables and grids: the row after a no-hanging row does not fit under it even
  // * reduced: the no-hanging row may stay alone at the bottom of its page.
  noHangingRowMayStayAlone: 'noHangingRowMayStayAlone',
  // * Grids: the layout of the grid is not supported yet, so the grid is not
  // * split. It is laid out as one block, reduced to fit the page if needed
  // * (see _keepGridWhole in grid.js).
  unsupportedGridLayout: 'unsupportedGridLayout',
  // * Tables and grids: a cell of a row that is itself a table or a grid,
  // * such as a table that is an item of a grid, is not split yet. The row
  // * is cut by its other cells, and this cell is laid out as one block
  // * (see isSplitIntoParts in children.js and splitCell in slicers.js).
  unsupportedCellLayout: 'unsupportedCellLayout',
  // * A forced page break, or a page break asked before or after an element,
  // * inside a row of a table or a grid is not followed: a row is cut in all
  // * its columns at once (see isInsideTableOrGridRow in pagebreaks.js).
  pageBreakInRowIgnored: 'pageBreakInRowIgnored',
});

export default class LayoutIssues {
  /**
   * @param {Object} params
   * @param {Document} params.document - the document the events are sent on
   */
  constructor({ document }) {
    this._document = document;
    this._issues = [];
  }

  /**
   * Adds an issue and writes it to the console.
   *
   * @param {Object} params
   * @param {string} params.kind - one of LAYOUT_ISSUE
   * @param {string} params.message - a short text for people
   * @param {Element} [params.element] - the element the issue is about
   * @param {number} [params.page] - the number of the page, when it is known
   *   already; otherwise it is found from the element when the issues are sent
   * @param {number} [params.difference] - by how many pixels the result
   *   differs from the plan
   * @param {number} [params.scale] - the scale applied to the element, if any
   * @returns {Object} the issue
   */
  report({ kind, message, element = null, page = null, difference = null, scale = null }) {
    const issue = {
      kind,
      message,
      page,
      element,
      tag: element ? element.tagName : null,
      // * The element as plain text, for readers outside the page, such as
      // * a Python script that reads the issues through Selenium: there the
      // * element itself is not plain data.
      elementId: element?.id || null,
      elementTestId: element?.getAttribute('data-testid') || null,
      difference,
      scale,
    };
    this._issues.push(issue);
    console.warn(`[HTML2PDF4DOC] Layout issue: ${message}`, issue);
    return issue;
  }

  /**
   * Finds the page of each issue that has an element and no page yet, and
   * sends LAYOUT_ISSUE_EVENT for each issue. Called once, when the layout is
   * finished.
   *
   * @param {function(Element): (number|null)} findPageOfElement
   */
  send(findPageOfElement) {
    this._issues.forEach(issue => {
      if (issue.page == null && issue.element) {
        issue.page = findPageOfElement(issue.element);
      }
      this._document.dispatchEvent(new CustomEvent(LAYOUT_ISSUE_EVENT, { detail: { ...issue } }));
    });
  }

  /**
   * The issues found so far, as copies.
   *
   * @returns {Object[]}
   */
  list() {
    return this._issues.map(issue => ({ ...issue }));
  }
}
