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
// Each issue belongs to a group, by its kind (see ISSUE_GROUP_OF_KIND): a
// problem on a page, a case that is not supported yet, or a note about a
// rule of the layout that was bent. The status panel and the console show
// the issues by these groups (see journal/issueGroups.js).
//
// The console (see docs/developer/MESSAGES.md):
// - in every mode, the issues the user gets are written once, at the end, as
//   one collapsed group (see printIssueGroups in issueGroups.js). This is the
//   place to find them when the status panel is closed or turned off;
// - in debug mode, each issue is also written when it is found, with its
//   element, so that a developer sees it in its place among the logs of the
//   modules and can open the element in the developer tools.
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
  // * An element that has nothing to split by and no type, such as a short
  // * paragraph of tall lines or a part of a table that its splitter could not
  // * cut, is taller than the room of a page, and it is reduced as a whole to
  // * fit (see the end of _parseNode in pages.js, and docs/OVERFLOW.md).
  wholeElementReduced: 'wholeElementReduced',
  // * The padding or border of a block is too tall for a page. It is cut off
  // * into a piece of its own (see findEdgeToCut). When it cannot be cut off,
  // * the block is reduced as a whole, with its content, to fit a page (see
  // * hasEdgeTallerThan and docs/UNSUPPORTED.md). It is a note: the pages are
  // * right.
  oversizedEdgeMitigated: 'oversizedEdgeMitigated',
  // * An element of a case that is not supported yet is replaced with a note:
  // * a long table inside a table cell, a long grid inside a grid (see
  // * unsupported.js). The element of the issue is the note.
  unsupportedElementReplaced: 'unsupportedElementReplaced',
  // * Tables and grids: a cell is set taller than a page, and its set height
  // * is removed (see releaseTallCells in unsupported.js).
  cellHeightReleased: 'cellHeightReleased',
  // * Content is drawn outside the box of its element and past the body of
  // * its page: content past a set height, or an element moved by
  // * position: relative or a transform (see _reportContentDrawnPastPages in
  // * validator.js). The layout does not see it; in print it is cut at the
  // * edge of the sheet or goes on an extra page. This kind is for content
  // * that the library cannot cut.
  contentDrawnPastPage: 'contentDrawnPastPage',
  // * The same content, cut at the bottom of the body: the pages are right.
  contentCutAtPageBottom: 'contentCutAtPageBottom',
  // * An element goes past the right edge of the printed area: in print it is
  // * cut there (see findWideContent in wideContent.js).
  contentWiderThanPage: 'contentWiderThanPage',
  // * A table, a grid or a flex container wider than the page is reduced as
  // * a whole to fit the width of the page (see fitWideContent).
  wideContentReduced: 'wideContentReduced',
  // * An element wider than the page is adapted for print: its set width is
  // * limited to the page, or the long lines of a PRE wrap (see
  // * fitWideContent).
  wideContentAdapted: 'wideContentAdapted',
  // * A font finished loading during the layout: the text changed its width
  // * after the pages were counted, so the pages may be wrong (see
  // * preprocess/fonts.js).
  fontLoadedDuringLayout: 'fontLoadedDuringLayout',
});

// * The kinds of issues that make the layout leave an element past the bottom
// * of its page: when the validator finds an overflow of the same page, the
// * user gets one issue, the overflow with these causes (see send).
export const CAUSES_OF_OVERFLOW = Object.freeze(new Set([
  LAYOUT_ISSUE.rowTallerThanPageKept,
]));

// * The kinds of issues about an element that the layout reduced as a whole
// * to fit a page: nothing inside it goes past the bottom of the page (see
// * _dropCausesInsideReducedElements).
const REDUCED_AS_WHOLE = Object.freeze(new Set([
  LAYOUT_ISSUE.wholeElementReduced,
  LAYOUT_ISSUE.oversizedEdgeMitigated,
]));

// * The groups of the issues, from the most serious to the least (see
// * docs/LAYOUT_ISSUES.md):
// * - layoutProblems: something is wrong on a page of the result, such as
// *   content past the bottom of the page;
// * - resources: a resource of the page did not load (the resource issues of
// *   preprocess.js), so something may be missing on a page;
// * - notSupportedYet: a case the library cannot lay out yet, so it is laid
// *   out in a simpler way;
// * - layoutNotes: a rule of the layout was bent to keep another one, and the
// *   result is fine, such as a row reduced more than usual.
export const ISSUE_GROUP = Object.freeze({
  layoutProblems: 'layoutProblems',
  resources: 'resources',
  notSupportedYet: 'notSupportedYet',
  layoutNotes: 'layoutNotes',
});

// * The group of each kind of the layout issues. The group follows from the
// * kind, so the code that reports an issue does not choose it.
export const ISSUE_GROUP_OF_KIND = Object.freeze({
  [LAYOUT_ISSUE.pageOverflow]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.rowTallerThanPageKept]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.bottomSignpostDoesNotFit]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.noHangingRowMayStayAlone]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.contentWiderThanPage]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.contentDrawnPastPage]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.fontLoadedDuringLayout]: ISSUE_GROUP.layoutProblems,
  [LAYOUT_ISSUE.unsupportedGridLayout]: ISSUE_GROUP.notSupportedYet,
  [LAYOUT_ISSUE.unsupportedCellLayout]: ISSUE_GROUP.notSupportedYet,
  [LAYOUT_ISSUE.unsupportedElementReplaced]: ISSUE_GROUP.notSupportedYet,
  [LAYOUT_ISSUE.pageBreakInRowIgnored]: ISSUE_GROUP.notSupportedYet,
  [LAYOUT_ISSUE.rowReducedBeyondLimitAfterNoHanging]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.tablePartReducedForSignpost]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.spanGroupReducedAsBlock]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.wholeElementReduced]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.oversizedEdgeMitigated]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.tfootAccident]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.cellHeightReleased]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.wideContentReduced]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.wideContentAdapted]: ISSUE_GROUP.layoutNotes,
  [LAYOUT_ISSUE.contentCutAtPageBottom]: ISSUE_GROUP.layoutNotes,
});

export default class LayoutIssues {
  /**
   * @param {Object} params
   * @param {Document} params.document - the document the events are sent on
   */
  constructor({ document, journal = null, printToConsole = false }) {
    this._document = document;
    this._journal = journal;
    // * Debug mode: each issue is written to the console when it is found.
    this._printToConsole = printToConsole;
    this._issues = [];
  }

  /**
   * Adds an issue and writes it to the journal of decisions, and, in debug
   * mode, to the console.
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
      // * A kind without a group is shown as a problem, so that it is not
      // * missed.
      group: ISSUE_GROUP_OF_KIND[kind] ?? ISSUE_GROUP.layoutProblems,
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
    this._printToConsole && console.warn(`[HTML2PDF4DOC] Layout issue: ${message}`, issue);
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
    this._dropCausesInsideReducedElements();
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

  _dropCausesInsideReducedElements() {
    // * A cause of an overflow, such as a row that could not be reduced, may
    // * stand inside an element that the layout then reduced as a whole to
    // * fit the page (wholeElementReduced, oversizedEdgeMitigated). Then
    // * nothing goes past the bottom of the page, and the cause does not tell
    // * the truth any more: the user gets the issue about the reduced element
    // * instead. The journal keeps both records.
    const reduced = this._issues
      .filter(issue => REDUCED_AS_WHOLE.has(issue.kind) && issue.element)
      .map(issue => issue.element);
    if (!reduced.length) return;
    this._issues = this._issues.filter(issue => !(
      CAUSES_OF_OVERFLOW.has(issue.kind)
      && issue.element
      && reduced.some(element => element.contains(issue.element))
    ));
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

  /**
   * Adds an issue found after the issues were sent, for example when a font
   * that comes after the document is shown moves the pages, and sends
   * LAYOUT_ISSUE_EVENT for it at once.
   *
   * @param {Object} params - see report
   * @returns {Object} the issue
   */
  reportAfterSend(params) {
    const issue = this.report(params);
    this._document.dispatchEvent(new CustomEvent(LAYOUT_ISSUE_EVENT, { detail: { ...issue } }));
    return issue;
  }
}
