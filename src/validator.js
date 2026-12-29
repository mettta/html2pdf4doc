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
    // * The line at which each element cut by _cutAtBottomOfBodies is cut,
    // * from the top of the root.
    this._cutLines = new Map();
    Object.assign(this, Logging);
  }

  // * Returns true when every page lies on its sheet and fits on it.
  init() {
    this._config.debugMode && console.log('🐙 i am Validator!');
    // * Content drawn past the pages is cut first, so that the checks of the
    // * pages see the pages as they are printed (see _cutAtBottomOfBodies).
    this._reportContentDrawnPastPages();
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

  // * Check 3: content that is drawn outside the box of its element and
  // * past the body of its page.
  // *
  // * The checks above compare the boxes of the elements, as the layout
  // * places them. Some content is drawn outside the box of its element:
  // * content that goes past a set height (overflow: visible), and an
  // * element moved by position: relative or by a transform. The layout and
  // * the checks above do not see it, but the printer does: such content is
  // * cut at the edge of the sheet, or, at the end of the document, it is
  // * printed on an extra page (see docs/OVERFLOW.md).
  // *
  // * The browser counts such content in the scrollHeight of the elements
  // * around it, up to the first one that clips it. So one read of the
  // * scrollHeight of the content flow tells whether something is drawn
  // * below the end of the last page. It does not tell what, and it does not
  // * see content that is drawn past a page in the middle of the document,
  // * inside a wrapper that goes on to the next page: the wrapper is taller
  // * than that content. So the elements that can draw outside their box
  // * are found by their styles, and the box of what each of them draws is
  // * compared with the bodies of the pages. This is done after the layout
  // * and the preview, when the pages are computed.
  // *
  // * The bottom margin of the sheet takes in what is drawn a little below
  // * the body: the margin of the page is 0 in print, and the bottom margin
  // * of the paper is drawn by the library (see _pageStyles in style.js and
  // * the safety placeholder in preview.js). Content that goes past the
  // * body by more than that margin makes the printer add a page, at the
  // * end of the document even a blank one. The margin is set by the user
  // * and may be 0, and then any such content does it. Only this content is
  // * cut at the bottom of the body (contentCutAtPageBottom), or, when it
  // * cannot be cut, only reported (contentDrawnPastPage). Neither changes
  // * the result of the validation: the pages are where they were computed.
  // TODO(cut-phase): the cut changes the document after the layout, inside
  // * the validator. Make it a phase of its own before the validation, so
  // * that the validator only reads and checks the result of the cut too.
  _reportContentDrawnPastPages() {
    const layoutIssues = this._node._context?.layoutIssues;
    if (!layoutIssues) return;
    const flow = this._DOM.getElement(this._selector.contentFlow);
    if (!flow) return;
    const rootTop = this._root.getBoundingClientRect().top;
    // * The bodies of the pages, in the order of the document.
    const bodies = [...this._DOM.getAllElements(`${this._selector.pageChrome} ${this._selector.pageBodySpacer}`)]
      .map(body => {
        const box = body.getBoundingClientRect();
        return { page: this._node.getRegisteredPageNumberForElement?.(body), top: box.top - rootTop, bottom: box.bottom - rootTop };
      })
      .filter(body => Number.isFinite(body.page))
      .sort((a, b) => a.top - b.top);
    if (!bodies.length) return;
    // * The printer adds a page for a quarter of a pixel past the bottom
    // * margin, so the tolerance is only for the steps in which the browser
    // * keeps positions far down a long document (up to 1/16px).
    const tolerance = 0.1;
    const bottomMargin = (parseFloat(this._config.printBottomMargin) || 0) + tolerance;
    const fitsABody = (top, bottom) => bodies.some(body => top >= body.top - tolerance && bottom <= body.bottom + bottomMargin);
    // * The page of a drawn band: the page whose body holds its top, or the
    // * last page whose body starts above it.
    const bodyOf = top => bodies.filter(body => body.top - tolerance <= top).at(-1) || bodies[0];

    // * The wrapper of an element reduced with a transform holds the reduced
    // * height, but the browser counts the size of the element before the
    // * reduction in the scrollHeight of the wrapper and of every element
    // * around it. That size is not drawn. So the bottom it gives is found
    // * once for each wrapper, and an element counts as drawing past its box
    // * only when what it draws goes lower than its box and than these
    // * bottoms of the wrappers in it. An element reduced with zoom does not
    // * need this: zoom reduces it in the layout too (see setReductionScale).
    // TODO(zoom-reduction): when every reduction is made with zoom, this
    // correction is not needed.
    const reducedBottoms = [...this._DOM.getAllElements('*', flow)]
      .filter(element => this._node.isNeutral(element) && element.firstElementChild
        && this._DOM.getComputedStyle(element.firstElementChild).transform !== 'none')
      .map(wrapper => ({ wrapper, bottom: this._getScrollBottom(wrapper) }));
    const reducedBottomIn = element => Math.max(-Infinity, ...reducedBottoms
      .filter(item => element.contains(item.wrapper))
      .map(item => item.bottom));

    // * The elements among these that draw past the body of their page.
    const findPastBodies = elements => elements.flatMap(element => {
      const drawn = this._getDrawnOutsideElement(element, reducedBottomIn);
      if (!drawn) return [];
      const top = drawn.top - rootTop;
      if (fitsABody(top, drawn.bottom - rootTop)) return [];
      // * An element around it may cut it before it gets past the page.
      const shownBottom = Math.min(drawn.bottom, this._getClipBottom(element, flow));
      if (shownBottom <= drawn.top || fitsABody(top, shownBottom - rootTop)) return [];
      return [{ element, drawn, body: bodyOf(top) }];
    });
    // * The page breaks are made by the library and hold the margins of
    // * the sheets.
    let found = findPastBodies([...this._DOM.getAllElements('*', flow)]
      .filter(element => !element.closest(this._selector.pageDivider)));
    // * Content that goes past an element goes past the elements around it
    // * too, so the innermost ones are cut first: they draw it. An element
    // * around them may draw something else of its own past the page, so the
    // * rest are compared again after the cut, and the innermost of those
    // * that still go past are cut too.
    // * What goes past the body is cut at the bottom of the body, so that
    // * nothing is left for the printer to print on a new sheet. The bottom
    // * margin of the sheet stays a safety for what is not found here.
    const causes = [];
    const cut = new Set();
    while (found.length) {
      const inner = found.filter(item => !found.some(other => other !== item && item.element.contains(other.element)));
      causes.push(...inner);
      this._cutAtBottomOfBodies(inner, rootTop).forEach(element => cut.add(element));
      found = findPastBodies(found.filter(item => !inner.includes(item)).map(item => item.element));
    }
    // TODO(issue-modes): the message about content that is cut is for the
    // journal and for the debug mode, not for the user: the user decides on
    // the sets of messages of the status panel for each mode. Until then it
    // is given to the user as a note.
    causes.forEach(({ element, body }) => {
      // * What cannot cut itself may be cut by an element around it.
      const isCut = [...cut].some(cutElement => cutElement.contains(element));
      layoutIssues.report({
        kind: isCut ? LAYOUT_ISSUE.contentCutAtPageBottom : LAYOUT_ISSUE.contentDrawnPastPage,
        message: isCut
          ? 'Content cut at the bottom of the page: content drawn outside its element went past the page.'
          : 'Unplanned blank page: content drawn outside its element goes past the bottom of the page.',
        element,
        page: body.page,
      });
    });
    // * Something drawn below the body of the last page that no element
    // * above explains, such as content that the styles above do not show.
    // * The flow may end in the middle of its last page: what is drawn below
    // * the flow and still on the page is not a problem.
    const lastPage = bodies.at(-1).page;
    const flowDrawnBottom = this._getScrollBottom(flow) - rootTop;
    if (flowDrawnBottom > Math.max(bodies.at(-1).bottom + bottomMargin, reducedBottomIn(flow) - rootTop + tolerance)
      && !causes.some(cause => cause.body.page === lastPage)) {
      layoutIssues.report({
        kind: LAYOUT_ISSUE.contentDrawnPastPage,
        message: 'Unplanned blank page: content drawn outside its element goes past the bottom of the page.',
        page: lastPage,
      });
    }
  }

  // * The part of what an element draws that lies outside its own box, as
  // * a band from top to bottom, or null. Only this band is compared with
  // * the bodies of the pages: an element that goes on to the next page is
  // * cut there by the layout, and only what it draws outside its box is not.
  // * The elements that can draw outside their box:
  // * - an element whose content goes past its height, when it does not
  // *   clip it (overflow: visible): the band from the bottom of its box to
  // *   the bottom of its content (see _getScrollBottom), unless that bottom
  // *   comes from a reduced element in it (see reducedBottomIn);
  // * - an element moved by position: relative: it is drawn at its box on
  // *   the screen, which holds the shift, and the band is the part of it
  // *   that its place in the layout does not cover;
  // * - an element moved by a transform: the layout does not tell where
  // *   its place is, so the whole box on the screen is the band. A transform
  // *   on an element that goes on to the next page is left out: its band
  // *   would cross a page anyway.
  // * The styles are read first, and the sizes only for the elements that
  // * may draw outside.
  _getDrawnOutsideElement(element, reducedBottomIn) {
    // * The wrapper of a reduced element is made by the library: the element
    // * in it is reduced to fit it, and the browser still counts its size
    // * before the reduction in the scrollHeight of the wrapper. The reduced
    // * element itself is measured instead, by its box on the screen.
    if (this._node.isNeutral(element)) return null;
    const style = this._DOM.getComputedStyle(element);
    if (style.display === 'none' || style.display === 'contents') return null;
    // * An element that is not drawn has no box to compare.
    if (element.getClientRects().length === 0) return null;
    const box = element.getBoundingClientRect();
    if (style.overflowY === 'visible' && style.display !== 'inline' && element.offsetHeight > 0
      && element.scrollHeight > element.clientHeight + 1) {
      const scrollBottom = this._getScrollBottom(element);
      if (scrollBottom > Math.max(box.bottom, reducedBottomIn(element)) + 0.1) {
        return { top: box.bottom, bottom: scrollBottom, kind: 'content', box };
      }
    }
    if (style.position === 'relative') {
      const shift = (parseFloat(style.top) || 0) || -(parseFloat(style.bottom) || 0);
      if (shift > 0) return { top: box.bottom - shift, bottom: box.bottom, kind: 'shift', box };
      if (shift < 0) return { top: box.top, bottom: box.top - shift, kind: 'shift', box };
    }
    if (style.transform !== 'none' && !element.querySelector(this._selector.pageDivider)) {
      return { top: box.top, bottom: box.bottom, kind: 'shift', box };
    }
    return null;
  }

  // * Cuts what each element draws past the bottom of the body of its page,
  // * and returns the set of the elements that were cut.
  // * The cut is overflow: clip, with overflow-clip-margin from the border
  // * box by the distance down to the bottom of the body: what is drawn above
  // * that line stays as the author made it, such as a picture that lies over
  // * the text after it, and only what goes past the body is not drawn. clip,
  // * unlike hidden, does not start a new formatting context, so the margins
  // * around do not change.
  // * Both axes are clipped, because Chrome ignores overflow-clip-margin when
  // * only one is. The margin is the same on every side, so what sticks out
  // * to a side or above the box by more than it is not drawn either.
  // * - Content past the height of an element is cut by the element itself.
  // * - An element moved by position: relative or a transform cannot cut
  // *   itself: its own box is what is moved. It is put in a wrapper of the
  // *   library that cuts it. Only a block is wrapped: a wrapper around an
  // *   inline element would change the lines around it, so such an element
  // *   is only reported.
  // * The wrappers are put first and measured after, so the layout is
  // * computed once for all of them.
  _cutAtBottomOfBodies(causes, rootTop) {
    const cut = new Set();
    const wrapped = [];
    causes.forEach(({ element, drawn, body }) => {
      const bodyBottom = body.bottom + rootTop;
      if (drawn.kind === 'content') {
        setClip(element, bodyBottom - drawn.box.bottom);
        cut.add(element);
        this._cutLines.set(element, body.bottom);
        return;
      }
      if (this._DOM.getComputedStyle(element).display !== 'block') return;
      const wrapper = this._node.createNeutral();
      wrapper.style.display = 'block';
      this._DOM.wrap(element, wrapper);
      wrapped.push({ element, wrapper, bodyBottom });
      this._cutLines.set(element, body.bottom);
    });
    wrapped
      .map(item => ({ ...item, bottom: item.wrapper.getBoundingClientRect().bottom }))
      .forEach(({ element, wrapper, bodyBottom, bottom }) => {
        setClip(wrapper, bodyBottom - bottom);
        cut.add(element);
      });
    return cut;

    function setClip(element, margin) {
      element.style.overflow = 'clip';
      element.style.overflowClipMargin = `border-box ${Math.max(0, margin)}px`;
    }
  }

  // * The line on the screen below which the elements around an element,
  // * up to the content flow, do not let it be drawn: the bottom of the
  // * padding box of those that do not show their overflow, with the
  // * overflow-clip-margin of those that clip. An element in position:
  // * absolute or fixed may be drawn outside them, so the search stops there.
  _getClipBottom(element, flow) {
    let bottom = Infinity;
    for (let current = element; current.parentElement && current.parentElement !== flow; current = current.parentElement) {
      const position = this._DOM.getComputedStyle(current).position;
      if (position === 'absolute' || position === 'fixed') break;
      const parent = current.parentElement;
      const style = this._DOM.getComputedStyle(parent);
      if (style.overflowY === 'visible' || style.display === 'inline' || style.display === 'contents') continue;
      const clipMargin = style.overflowY === 'clip' ? style.overflowClipMargin : '';
      const height = clipMargin.includes('border-box') ? parent.offsetHeight : parent.clientTop + parent.clientHeight;
      const margin = parseFloat(clipMargin.match(/[\d.]+px/)?.[0]) || 0;
      const ratio = parent.offsetHeight > 0 ? parent.getBoundingClientRect().height / parent.offsetHeight : 1;
      bottom = Math.min(bottom, parent.getBoundingClientRect().top + (height + margin) * ratio);
    }
    return bottom;
  }

  // * Where the content of an element ends on the screen: the top of its box,
  // * its top border, which scrollHeight does not count, and its
  // * scrollHeight. These are in the units of the element, so they are scaled by the ratio of the box on the screen to offsetHeight, for
  // * an element inside a zoom or a transform.
  _getScrollBottom(element) {
    const box = element.getBoundingClientRect();
    const ratio = element.offsetHeight > 0 ? box.height / element.offsetHeight : 1;
    return box.top + (element.clientTop + element.scrollHeight) * ratio;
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
    // * An element that was cut is drawn down to the line of its cut at most
    // * (see _cutAtBottomOfBodies), whatever its box on the screen says, as
    // * for an element moved by position: relative.
    const cutLineOf = el => {
      for (let current = el; current && current !== this._root; current = current.parentElement) {
        if (this._cutLines.has(current)) return this._cutLines.get(current);
      }
      return Infinity;
    };
    const pageEndBottoms = _pageEndByPage.map(el => el
      ? Math.min(this._node.getBottom(el, this._root), cutLineOf(el))
      : undefined);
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
