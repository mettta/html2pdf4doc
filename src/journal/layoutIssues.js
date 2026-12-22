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
// TODO(layout-issues-system): which issues go to the console, and in which
// mode, is to be decided for the whole library (claude/todo_layout_issues_system.md).
//
// Each issue is also a warning in the journal of decisions (see
// decisionJournal.js), so that the journal has the whole picture: the code
// that finds a problem reports it here once, and this module writes it to
// both. The journal keeps the details that are not for the user: the
// element that was split, the row, the reason, the values.
//
// An issue may be the cause of an overflow of its page: the layout could
// not place an element of the document, and the validator then finds the
// content past the bottom of that page (pageOverflow). The user gets one
// issue for both: the overflow of the page, with what caused it (see
// CAUSES_OF_OVERFLOW and send). The journal keeps both records.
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
  // * Tables: the TFOOT leaves no room for the last row even on a new page,
  // * so the last part of the table is reduced as one block (see
  // * _reportTfootAccident in table.js).
  tfootAccident: 'tfootAccident',
  // * Tables: a group of rows joined by a cell with ROWSPAN is taller than
  // * a page, and is reduced as one block (see _startSpanGroupBlock in
  // * table.js).
  spanGroupReducedAsBlock: 'spanGroupReducedAsBlock',
  // * Tables and grids: a row taller than a page could not be reduced to the
  // * page, and stays where it is: it goes past the bottom of its page
  // * (see _forwardOverflowFallback in rowSplitter.js). A cause of pageOverflow.
  rowTallerThanPageKept: 'rowTallerThanPageKept',
  // * An element of a case that is not supported yet is replaced with a note:
  // * a long table inside a table cell, a long grid inside a grid (see
  // * unsupported.js). The element of the issue is the note.
  unsupportedElementReplaced: 'unsupportedElementReplaced',
  // * Tables and grids: a cell is set taller than a page, and its set height
  // * is removed (see releaseTallCells in unsupported.js).
  cellHeightReleased: 'cellHeightReleased',
});

// * The kinds of issues that make the layout leave an element past the bottom
// * of its page: when the validator finds an overflow of the same page, the
// * user gets one issue, the overflow with these causes (see send).
export const CAUSES_OF_OVERFLOW = Object.freeze(new Set([
  LAYOUT_ISSUE.rowTallerThanPageKept,
]));

export default class LayoutIssues {
  /**
   * @param {Object} params
   * @param {Document} params.document - the document the events are sent on
   */
  constructor({ document, journal = null }) {
    this._document = document;
    this._journal = journal;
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
   * @param {Object} [params.record] - the details for the journal of
   *   decisions: owner, ownerKind, target, decision, reason, values (see
   *   DecisionJournal.record). By default the record is about the element
   *   of the issue, and its decision is the kind.
   * @returns {Object} the issue
   */
  report({ kind, message, element = null, page = null, difference = null, scale = null, record = {} }) {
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
    this._recordInJournal(issue, record);
    console.warn(`[HTML2PDF4DOC] Layout issue: ${message}`, issue);
    return issue;
  }

  _recordInJournal(issue, record) {
    // * A warning in the journal of decisions for each issue. The owner is
    // * the element the code that found the issue works on (a table, a grid),
    // * or the element of the issue, or the document for an issue of a page.
    if (!this._journal) return;
    const owner = record.owner || issue.element || this._document.documentElement;
    this._journal.record({
      owner,
      ownerKind: record.ownerKind || (record.owner || issue.element ? owner.tagName.toLowerCase() : 'document'),
      target: record.target ?? null,
      decision: record.decision || issue.kind,
      reason: record.reason ?? null,
      detail: issue.message,
      level: 'warning',
      values: {
        ...(record.values || {}),
        ...(issue.page != null ? { page: issue.page } : {}),
        ...(issue.difference != null ? { difference: issue.difference } : {}),
        ...(issue.scale != null ? { scale: issue.scale } : {}),
      },
    });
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
    });
    this._dropRepeatedIssues();
    this._joinCausesWithOverflows();
    this._issues.forEach(issue => {
      this._document.dispatchEvent(new CustomEvent(LAYOUT_ISSUE_EVENT, { detail: { ...issue } }));
    });
  }

  _dropRepeatedIssues() {
    // * An element may be laid out more than once, for example a table that
    // * is split again after it moves, and report the same problem each
    // * time. The user gets one issue for one problem: the same kind, the
    // * same element, the same message. The journal keeps every record.
    const seen = new Map();
    this._issues = this._issues.filter(issue => {
      if (!issue.element) return true;
      const key = `${issue.kind}|${issue.message}`;
      const elements = seen.get(key) || new Set();
      seen.set(key, elements);
      if (elements.has(issue.element)) return false;
      elements.add(issue.element);
      return true;
    });
  }

  _joinCausesWithOverflows() {
    // * The overflow of a page and the issues on that page that caused it
    // * become one issue for the user: the overflow, with the causes in
    // * `causes` and their messages after its own. A cause on a page without
    // * an overflow stays an issue of its own.
    const overflows = new Map(this._issues
      .filter(issue => issue.kind === LAYOUT_ISSUE.pageOverflow && issue.page != null)
      .map(issue => [issue.page, issue]));
    this._issues = this._issues.filter(issue => {
      const overflow = CAUSES_OF_OVERFLOW.has(issue.kind) && overflows.get(issue.page);
      if (!overflow) return true;
      overflow.causes = [...(overflow.causes || []), { ...issue }];
      overflow.message = `${overflow.message} ${issue.message}`;
      return false;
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
