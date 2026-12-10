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

  init() {
    this._config.debugMode && console.log('🐙 i am Validator!');
    this._validateLayout();
  }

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
        message: `The content goes past the bottom of page ${data.pageNumber}.`,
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
    const paperGapTops = paperGapElements.map(paperGap => this._node.getTop(paperGap, this._root));
    const pageGapTops = pageGapElements.map(pageGap => this._node.getTop(pageGap, this._root));
    for (let index = 0; index < paperGapTops.length; index += 1) {
      const paperGapTop = paperGapTops[index];
      const pageGapTop = pageGapTops[index];
      if (paperGapTop !== pageGapTop) {
        // * Here is an array of elements collected in sequence, with indices from zero without skips.
        // * Therefore, the page number is the 'index + 1'.
        const problemPageNumber = index + 1;
        (pagesWithOverflow[problemPageNumber] ??= {}).pageNumber = problemPageNumber;
        (pagesWithOverflow[problemPageNumber] ??= {}).paperGap = paperGapElements[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).pageGap = pageGapElements[index];
        (pagesWithOverflow[problemPageNumber] ??= {}).gapDifference = Math.abs(pageGapTop - paperGapTop);
      }
    }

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
