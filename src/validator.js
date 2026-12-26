import * as Logging from './utils/logging.js';
import { LAYOUT_ISSUE } from './journal/layoutIssues.js';

export default class Validator {
  constructor({
    config,
    DOM,
    selector,
    node,
    layout,
    pages,
    previewValidations,
  }) {
    this._config = config;
    this._selector = selector;
    this._DOM = DOM;
    this._node = node;
    this._layout = layout;
    this._root = layout.root;

    this._pageCount = pages.length;
    this._accumulatedAssertions = previewValidations;

    this._assert = config.consoleAssert ? true : false;
    Object.assign(this, Logging);
  }

  // * Returns true when every page lies on its sheet and fits on it.
  init() {
    this._config.debugMode && console.log('🐙 i am Validator!');
    this._validateLayout();
    return Object.keys(this._accumulatedAssertions).length === 0;
  }

  // * The numbers of the pages that do not lie on their sheets or do not fit
  // * on them, after init.
  getPagesWithProblems() {
    return Object.keys(this._accumulatedAssertions).map(Number);
  }

  // * Checks that the preview is computed correctly: the content of every
  // * page lies on its sheet of paper and fits on it. A page that does not
  // * fit overflows in print: its end lies on the bottom margin of the sheet,
  // * and a larger overflow adds an extra, mostly empty page. Every problem
  // * found is a layout issue, and with consoleAssert it fails the assertion
  // * below, so that a test catches it and the bug in the layout that caused
  // * it can be fixed.
  // * It runs after the preview and after the deferred rendering of the page
  // * (see app.js), so that it sees the final sizes of the content.
  _validateLayout() {
    const pagesWithOverflow = this._collectPageOverflowAssertions();

    for (const [page, data] of Object.entries(pagesWithOverflow)) {
      this._accumulatedAssertions[page] = {
        ...(this._accumulatedAssertions[page] || {}),
        ...data,
      };
    }

    this._reportPageOverflows();

    this.strictAssert(Object.keys(this._accumulatedAssertions).length === 0, 'Page overflow detected:', this._accumulatedAssertions);
  }

  // * Each page with an overflow is a layout issue. Its difference is the
  // * largest of the differences found for the page: the balancer of the
  // * preview below zero (see preview.js), the gaps between the pages that
  // * do not line up, the end of the page below its body.
  _reportPageOverflows() {
    const layoutIssues = this._node._context?.layoutIssues;
    if (!layoutIssues) return;
    for (const data of Object.values(this._accumulatedAssertions)) {
      const differences = [
        data.balancer < 0 ? -data.balancer : null,
        data.gapDifference,
        data.pageEndDifference,
      ].filter(Number.isFinite);
      layoutIssues.report({
        kind: LAYOUT_ISSUE.pageOverflow,
        // * The number of the page is in `page`, not in the text, so that the
        // * same problem on several pages is told once with all its pages
        // * (see journal/issueGroups.js).
        message: 'The content goes past the bottom of the page.',
        page: data.pageNumber,
        difference: differences.length ? Math.max(...differences) : null,
      });
    }
  }

  _collectPageOverflowAssertions() {
   // * selectors
    const paperGapSelector = `${this._selector.paperFlow} ${this._selector.virtualPaperGap}`;
    const pageGapSelector = `${this._selector.contentFlow} ${this._selector.virtualPaperGap}`;
    const contentFlowEndSelector = `${this._selector.contentFlow} ${this._selector.contentFlowEnd}`;
    const bodySpacerSelector = `${this._selector.pageChrome} ${this._selector.pageBodySpacer}`;


    const pagesWithOverflow = {};

    // * Check 1: every page of the content starts on its own sheet of paper.
    // *
    // * The preview puts each page break of the content on its sheet with
    // * the balancer of the page (see _balanceFooters in preview.js). If a
    // * page break is lower than its sheet, the content above it has grown
    // * taller than the page it was computed for, for example because an
    // * element changed its size after the preview was built: that page
    // * overflows by the difference. If a page break is higher than its
    // * sheet, the pages are not where they were computed either. Both are
    // * reported.
    // *
    // * The positions are compared exactly, in fractions of a pixel, the same
    // * way the preview measured them when it set the balancers. In whole
    // * pixels a page break that lies on its sheet could still be read 1px
    // * away, because offsetTop is rounded separately for each positioned
    // * parent of the element.
    // *
    // * A difference smaller than half a pixel is not reported. The browser
    // * does not keep positions more exactly than that: far down a long
    // * document it keeps them in steps of up to 1/16px.

    // * Separators/balancers.
    const paperGapElements = [...this._DOM.getAllElements(paperGapSelector)];
    const pageGapElements = [...this._DOM.getAllElements(pageGapSelector)];
    this._assertElementsCount(
      this._pageCount - 1, // * last page has no gap
      {
        paperGapElements,
        pageGapElements,
      }
    );
    const exactTop = element => element.getBoundingClientRect().top - this._root.getBoundingClientRect().top;
    const gapTolerancePx = 0.5;
    const paperGapTops = paperGapElements.map(exactTop);
    const pageGapTops = pageGapElements.map(exactTop);
    for (let index = 0; index < paperGapTops.length; index += 1) {
      const paperGapTop = paperGapTops[index];
      const pageGapTop = pageGapTops[index];
      if (Math.abs(paperGapTop - pageGapTop) >= gapTolerancePx) {
        // * Here is an array of elements collected in sequence, with indices from zero without skips.
        // * Therefore, the page number is the 'index + 1'.
        const problemPageNumber = index + 1;
        (pagesWithOverflow[problemPageNumber] ??= {}).pageNumber = problemPageNumber;
        (pagesWithOverflow[problemPageNumber] ??= {}).paperGap = paperGapElements[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).pageGap = pageGapElements[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).gapDifference = Math.abs(pageGapTop - paperGapTop);
      }
    }

    // * Check 2: the content of every page ends within the body of its page.
    // *
    // * The body of a page is the part of its sheet between the header and
    // * the footer. The last element of each page, which the layout registers
    // * as the end of the page, must end above the bottom of the body. If it
    // * ends below, the content of the page does not fit on its sheet: the
    // * page overflows by the difference.

    // * Page ends and page bodies/
    // * - there can be different numbers for bodySpacerElements / pageEndElements,
    // * because the end of the page is not always possible for beginners' tails
    const _bodySpacersByPageNum = [];
    const bodySpacerElements = [...this._DOM.getAllElements(bodySpacerSelector)];
    for (const el of bodySpacerElements) {
      const page = this._node.getRegisteredPageNumberForElement?.(el);
      this.strictAssert(!Number.isNaN(page), 'bodySpacer has no valid page marker', el);
      _bodySpacersByPageNum[page] = el;
    }

    const _pageEndByPage = [];
    const pageEndRegistry = this._node.getRegisteredPageEnds?.();
    if (pageEndRegistry && pageEndRegistry.size) {
      for (const [page, el] of pageEndRegistry.entries()) {
        _pageEndByPage[page] = el;
      }
    }

    const bodyBottoms = _bodySpacersByPageNum.map(body => body ? this._node.getBottom(body, this._root) : undefined);
    const pageEndBottoms = _pageEndByPage.map(el => el ? this._node.getBottom(el, this._root) : undefined);
    for (let index = 0; index < bodyBottoms.length; index += 1) {
      const bodyBottom = bodyBottoms[index];
      const pageEndBottom = pageEndBottoms[index];
      if (bodyBottom < pageEndBottom) {
        // * Here is an array of elements (_bodySpacersByPageNum), whose indexes are page numbers.
        const problemPageNumber = index;
        (pagesWithOverflow[problemPageNumber] ??= {}).pageNumber = problemPageNumber;
        (pagesWithOverflow[problemPageNumber] ??= {}).overflowingPageEnd = _pageEndByPage[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).overflowingPage = _bodySpacersByPageNum[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).pageEndDifference = pageEndBottom - bodyBottom;
      }
    }

    return pagesWithOverflow
  }

  _assertElementsCount(expected, elementsMap) {
    const details = [];

    for (const name in elementsMap) {
      const arr = elementsMap[name];

      if (!Array.isArray(arr)) {
        details.push(`${name}=not an array`);
        continue;
      }

      if (arr.length !== expected) {
        details.push(`${name}=${arr.length}`);
      }
    }

    this.strictAssert(
      details.length === 0,
      `The number of structural elements does not match. Expected ${expected}, mismatched: ${details.join(', ')}`
    );
  }
}
