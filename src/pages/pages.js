import arrayFromString from './arrayFromString.js';
import * as Logging from '../utils/logging.js';
import { LAYOUT_ISSUE } from '../journal/layoutIssues.js';
import { createHideIgnorableSpacerParagraphMutation } from '../mutations/commands.js';

const CONSOLE_CSS_COLOR_PAGES = '#66CC00';
const CONSOLE_CSS_PRIMARY_PAGES = `color: ${CONSOLE_CSS_COLOR_PAGES};font-weight:bold`;
const CONSOLE_CSS_LABEL_PAGES = `border:1px solid ${CONSOLE_CSS_COLOR_PAGES};`
                              + `background:#EEEEEE;`
                              + `color:${CONSOLE_CSS_COLOR_PAGES};`

const CONSOLE_CSS_END_LABEL = `background:#999;color:#FFF;padding: 0 4px;`;

export default class Pages {

  constructor({
    config,
    DOM,
    node,
    selector,
    layout,
    referenceWidth,
    referenceHeight,
    mutationQueue,
  }) {

    Object.assign(this, Logging);

    // * From config:
    this._debug = config.debugMode ? { ...config.debugConfig.pages } : {};
    this._assert = config.consoleAssert ? true : false;

    // * Private
    this._selector = selector;
    this._node = node;

    this._configSelectors = {
      noHanging: config.noHangingSelectors,
      pageBreakBefore: config.pageBreakBeforeSelectors,
      pageBreakAfter: config.pageBreakAfterSelectors,
      forcedPageBreak: config.forcedPageBreakSelectors,
      noBreak: config.noBreakSelectors,
      noScale: config.noScaleSelectors,
      media: config.mediaSelectors,
      caption: config.captionSelectors,
      garbage: config.garbageSelectors,
    }

    // ***:
    this._DOM = DOM;

    this._root = layout.root;
    this._contentFlow = layout.contentFlow;

    this._referenceWidth = referenceWidth;
    this._referenceHeight = referenceHeight;
    this._mutationQueue = mutationQueue;

    // * The piece cut off above a block is reduced into the space left on the
    // * page, by the rule for images (see _placeTopEdgePiece). Set to false
    // * to move such a piece to the next page at its own size instead.
    this._reduceTopEdgePieceIntoSpaceLeft = true;

    // todo
    // 1) move to config
    // Paragraph:
    this._minLeftLines = 2;
    this._minDanglingLines = 2;
    this._minBreakableLines = this._minLeftLines + this._minDanglingLines;
    // Table:
    // # can be a single row with long content
    this._minLeftRows = 1; // ! min 1!
    this._minDanglingRows = 1;  // ! min 1!
    this._minBreakableRows = 1; // this._minLeftRows + this._minDanglingRows;
    // Code:
    this._minPreFirstBlockLines = 3;
    this._minPreLastBlockLines = 3;
    this._minPreBreakableLines = this._minPreFirstBlockLines + this._minPreLastBlockLines;
    // Grid:
    this._minBreakableGridRows = 4;

    // * Base font size in px; used as the limit for layout differences
    // * that are still treated as small (see _fitTablePartAboveBottomSignpost).
    this._baseFontSize = parseFloat(config.printFontSize) || 16;

    // TODO make function
    // * From config:
    // - if null is set - the element is not created in createSignpost().
    this._signpostHeight = parseFloat(config.splitLabelHeight) || 0;

    // TODO: # _minimumBreakableHeight
    this._commonLineHeight = this._node.getLineHeight(this._root);
    this._minimumBreakableHeight = this._commonLineHeight * this._minBreakableLines;

    // * ***
    this._contentFlowEnd;
    // * Public

    this.pages = [];
  }

  // * Before the first page is found, the content is prepared for the layout
  // * in one piece: elements are wrapped, replaced or released, and the
  // * elements that match the selectors of the config are marked, with the
  // * page breaks put in. This part sends no steps of progress: the status
  // * panel shows "Preparing the layout" (see App). The progress starts with
  // * the pages (see _calculatePageStarts).
  async calculate() {
    this._removeGarbageElements();
    this._node.wrapStandaloneSvgs(this._contentFlow);
    this._node.wrapBlockMathFormulas(this._contentFlow);
    this._node.releaseScreenHeights(this._contentFlow);
    // * Before the steps that read heights: the width of an element changes
    // * its height.
    this._node.fitWideContent(this._contentFlow, { width: this._referenceWidth });
    this._node.releaseTallCells(this._contentFlow, { fullPageHeight: this._referenceHeight });
    this._node.replaceUnsupportedElements(this._contentFlow, { fullPageHeight: this._referenceHeight });
    this._prepareConfigSelectorConstraints();
    await this._calculatePageStarts();
    this._fitWideAtomicElements();
    this._resolvePageEnds();

    this._debug._ && console.log('%c ✔ Pages.calculate()', CONSOLE_CSS_LABEL_PAGES, this.pages);

    return this.pages;
  }

  _removeGarbageElements() {
    const _garbageSelectors = arrayFromString(this._configSelectors.garbage);
    if (_garbageSelectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(_garbageSelectors, this._contentFlow);
      elements.forEach(element => {
        this._DOM.removeNode(element)
      });
    }
  }

  _prepareConfigSelectorConstraints() {
    this._debug._ && console.groupCollapsed('🗂️ prepare config selector constraints');
    const _noHangingSelectors = arrayFromString(this._configSelectors.noHanging);
    const _pageBreakBeforeSelectors = arrayFromString(this._configSelectors.pageBreakBefore);
    const _pageBreakAfterSelectors = arrayFromString(this._configSelectors.pageBreakAfter);
    const _forcedPageBreakSelectors = arrayFromString(this._configSelectors.forcedPageBreak);
    const _noBreakSelectors = arrayFromString(this._configSelectors.noBreak);
    const _noScaleSelectors = arrayFromString(this._configSelectors.noScale);

    const _noHangingElements = this._prepareNoHangingElements(_noHangingSelectors);
    const _pageBreakElements = this._prepareForcedPageBreakElements({
      beforeSelectors: _pageBreakBeforeSelectors,
      afterSelectors: _pageBreakAfterSelectors,
      forcedSelectors: _forcedPageBreakSelectors
    });
    const _noBreakElements = this._prepareNoBreakElements(_noBreakSelectors);
    this._prepareNoScaleElements(_noScaleSelectors);
    this._prepareMediaElements({
      mediaSelectors: arrayFromString(this._configSelectors.media),
      captionSelectors: arrayFromString(this._configSelectors.caption),
    });
    this._debug._ && console.groupEnd('🗂️ prepare config selector constraints');
  }

  // * No-hanging elements.
  // * A no-hanging element (a heading, a field label) introduces the content
  // * that follows it, and the rule exists to keep the two together for the reader.
  // * "Must not be the last element on a page" is only the means to that end:
  // * the element must not be separated from what comes after it.
  // *
  // * When the rule cannot be kept in full, it is broken as close as
  // * possible to its purpose. If a chain of no-hanging elements cannot go to
  // * the next page whole together with the content after it, the break goes
  // * above the last no-hanging element of the chain, not after the whole chain:
  // * the last one, which introduces the content, stays with that content.
  // * A break higher in the chain is also allowed when needed.
  // * The main flow does this in findBetterPageStart (node/modules/pagebreaks.js),
  // * and the table and grid splitters do it for no-hanging rows
  // * in _placeRowAfterNoHangingRows (node/elements/rowSplitter.js).
  // *
  // * Each matching element gets the noHanging mark. If the element ends
  // * its parent (it is the last child, possibly through several levels,
  // * and no text follows it there; an inline element must also be all
  // * the content of the parent),
  // * the outermost such parent gets the mark too, so that it is not left
  // * at the end of a page either (see findLastChildParent).
  _prepareNoHangingElements(selectors) {
    if (selectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(selectors, this._contentFlow, 'noHangings');
      elements.forEach(element => {
        this._node.noteNoHangingInside(element);
        // * A phrase at the end of a table cell holds the row: the next row
        // * follows it. At the end of the table it holds the table.
        const cell = this._node.findCellEndingWith(element, this._contentFlow);
        const marked = cell && cell !== element ? [element, cell] : [element];
        marked.forEach(place => {
          this._node.markNoHanging(place);
          // * A label or a word inside a paragraph does not make the whole
          // * paragraph no-hanging (see passesNoHangingToParent).
          const lastChildParent = this._node.findLastChildParent(
            place, this._contentFlow, { noHanging: true }
          );
          if (lastChildParent) {
            this._node.markNoHanging(lastChildParent, 'parent');
          }
        });
      });
      this._debug._ && elements.length && console.log('✓ noHangings got the flag');
    }
  }

  // * A bottom signpost ("table continues on the next page") belongs to the table
  // * part above it and must never start a page: that page would hold only the label,
  // * because the next part starts a new page anyway (after a forced page break).
  // *
  // * The table splitter sizes each part so that the part and its signposts fit
  // * on the page, and draws the signposts a little lower than it reserves for them.
  // * If the part and the bottom signpost still do not fit, the layout differs from
  // * the measurements made during the split: for example, rounding, or text that
  // * wraps differently with other fonts. Splitting the table again would be costly,
  // * so the part is drawn smaller by the overflow instead, and the signpost moves up
  // * to where the splitter planned it. Only the part is reduced, not the signpost.
  // *
  // * An overflow up to the base font size is treated as a small difference.
  // * A larger one means a real difference, such as a line that wrapped differently:
  // * the part is still reduced, so that no page is left almost empty,
  // * and a failed assertion reports it (seen in our tests, not by users).
  // *
  // * This applies only when the part itself fits on the page and only the signpost
  // * does not. A part that does not fit by itself, such as a part with a row taller
  // * than a page, is a different case: it overflows the page by design,
  // * and the signpost goes on as any other element.
  // *
  // * Returns true when the part was reduced and the signpost stays on the page.
  _fitTablePartAboveBottomSignpost(signpost, signpostBottom) {
    const pageBottom = this.pages.at(-1).pageBottom;
    const overflow = signpostBottom - pageBottom;
    const tablePart = this._DOM.getLeftNeighbor(signpost);
    if (!tablePart || this._DOM.getElementTagName(tablePart) !== 'TABLE') {
      this.strictAssert(false, '[pages] A table bottom signpost does not fit on the page, and there is no table part right before it.', { signpost, tablePart });
      return false;
    }
    if (this._node.getBottom(tablePart, this._root) > pageBottom) {
      return false;
    }
    const scale = this._node.scaleElementDownInPlace(tablePart, overflow);
    if (scale === 1) {
      this._node._context?.layoutIssues.report({
        kind: LAYOUT_ISSUE.bottomSignpostDoesNotFit,
        message: 'A table bottom signpost does not fit on the page, and the table part above it could not be reduced.',
        element: tablePart,
        difference: overflow,
      });
      this.strictAssert(false, '[pages] A table bottom signpost does not fit on the page, and the table part above it could not be reduced.', { signpost, tablePart, overflow });
      return false;
    }
    // * The part keeps its box in the layout, and only its drawing is smaller.
    // * The signpost moves up into the freed space with a negative top margin.
    // * The bottom margin of the part is not used for this: the preview resets
    // * the bottom margins of the last elements on a page.
    this._DOM.setStyles(signpost, { 'margin-top': [`${-overflow}px`, 'important'] });
    if (overflow > this._baseFontSize) {
      this._node._context?.layoutIssues.report({
        kind: LAYOUT_ISSUE.tablePartReducedForSignpost,
        message: 'A table part with its bottom signpost was taller than planned by more than the base font size, and was reduced to fit the page.',
        element: tablePart,
        difference: overflow,
        scale,
      });
    }
    this.strictAssert(
      overflow <= this._baseFontSize,
      '[pages] A table part with its bottom signpost was taller than planned by more than the base font size, and was reduced to fit the page.',
      { tablePart, overflow, scale },
    );
    this._debug._parseNode && console.log('[pages] table part reduced to keep its bottom signpost on the page', { tablePart, overflow, scale });
    return true;
  }

  _prepareNoBreakElements(selectors) {
    if (selectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(selectors, this._contentFlow, 'noBreaks');
      elements.forEach(element => {
        this._node.markNoBreak(element);
      });
      this._debug._ && elements.length && console.log('✓ noBreaks got the flag');
    }
  }

  // * No-scale elements.
  // * A no-scale element must keep its size, for example a diagram the reader
  // * has to see in detail. It is not reduced to fit the space left on a page:
  // * it moves to the next page instead. There it is reduced only if it does
  // * not fit even there, under what must stay with it on that page
  // * (see isNoScaleBlock and canReduceBlockIntoSpace, docs/MEDIA_POLICY.md).
  // * Only the matching elements get the noScale mark. Their descendants
  // * are no-scale too, and so is a block that contains a no-scale element,
  // * since reducing the block would reduce the element: isNoScaleBlock
  // * looks for the mark around and inside a block.
  _prepareNoScaleElements(selectors) {
    if (selectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(selectors, this._contentFlow, 'noScales');
      elements.forEach(element => this._node.markNoScale(element));
      this._debug._ && elements.length && console.log('✓ noScales got the flag');
    }
  }

  // * Media and caption elements from the config.
  // * A media element is placed like an image (the media type in
  // * getAtomicType), for markup that the library does not recognize by
  // * itself, such as a chart drawn in a div. A caption is for markup
  // * without the tags of a figure, such as div.figure with p.caption made
  // * by older versions of docutils and Sphinx. A caption right before or
  // * right after a media block is placed with it as one block, like a
  // * figure with its caption (see groupCaptionsWithMedia). A caption
  // * anywhere else is ordinary text.
  // * A figure with several images and one caption is prepared here too,
  // * after the media from the config is known (see groupFigures).
  _prepareMediaElements({ mediaSelectors, captionSelectors }) {
    if (mediaSelectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(mediaSelectors, this._contentFlow, 'media');
      elements.forEach(element => this._node.markMedia(element));
      this._debug._ && elements.length && console.log('✓ media got the flag');
    }
    const figures = this._node.groupFigures(this._contentFlow);
    this._debug._ && figures.length && console.log('✓ figures with several images', { figures });
    if (captionSelectors.length) {
      const elements = this._node.resolveConfigSelectorConstraints(captionSelectors, this._contentFlow, 'captions');
      elements.forEach(element => this._node.markCaption(element));
      const groups = this._node.groupCaptionsWithMedia(elements);
      this._debug._ && elements.length && console.log('✓ captions got the flag', { groups });
    }
  }

  // * The forced page breaks are found in two passes: one that only reads
  // * the page and plans where the breaks go (_planForcedPageBreaks), and one
  // * that only inserts them (_insertForcedPageBreaks). A check after each
  // * insert reads the styles, and for the start of the content the heights,
  // * of the elements around; a read right after a change makes the browser
  // * work out the styles and the layout of the whole document again. With a
  // * check and an insert for every break, a document with many breaks took
  // * a time that grew as the square of their number. In two passes the
  // * browser does that work once.
  _prepareForcedPageBreakElements({ beforeSelectors, afterSelectors, forcedSelectors }) {
    // ** Must be called after _prepareNoHangingElements()

    const pageStarters = beforeSelectors.length
                       ? this._node.resolveConfigSelectorConstraints(beforeSelectors, this._contentFlow, 'pageStarters')
                       : [];
    const pageEnders = afterSelectors.length
                     ? this._node.resolveConfigSelectorConstraints(afterSelectors, this._contentFlow, 'pageEnders')
                     : [];
    // there's at least one element:
    const forcedPageStarters = this._node.resolveConfigSelectorConstraints(forcedSelectors, this._contentFlow, 'forcedPageStarters');

    // ** If the element is the FIRST child of nested FIRST children of a content flow,
    // ** we do not process it further for page breaks.
    // ** This ensures that page breaks are only made where they have not already been made for other reasons.
    // *** And consider that the first element is actually a service element ContentFlowStart.
    // ** The matches are grouped by selector, not in document order,
    // ** and nested matches can share the same first-child parent.
    // ** So check every element, not only the first one in the list.
    for (let i = pageStarters.length - 1; i >= 0; i -= 1) {
      if (this._startsContent(pageStarters[i])) {
        pageStarters.splice(i, 1);
      }
    }
    // ** If the element is the LAST child of nested LAST children of a content flow,
    // ** we do not process it further for page breaks.
    // ** This ensures that page breaks are only made where they have not already been made for other reasons.
    // *** And consider that the last element is actually a service element ContentFlowEnd.
    // ** As for the starters, the matches are grouped by selector, so the
    // ** element that ends the content may be anywhere in the list.
    // ** So check every element, not only the last one in the list.
    for (let i = pageEnders.length - 1; i >= 0; i -= 1) {
      if (this._endsContent(pageEnders[i])) {
        pageEnders.splice(i, 1);
      }
    }
    // LEGACY(page-break-edges): only the last match in the list was checked.
    // if (pageEnders.length) {
    //   const inspectedElement = pageEnders.at(-1);
    //   if (this._endsContent(inspectedElement)) {
    //     pageEnders.pop()
    //   };
    // }

    const plan = this._planForcedPageBreaks({ pageStarters, forcedPageStarters, pageEnders });
    this._insertForcedPageBreaks(plan);
  }

  // * Decides where the forced page breaks go, without changing the page.
  // * The checks see the planned breaks as if they were inserted already, in
  // * the order the breaks were inserted before (see
  // * LEGACY(forced-breaks-one-pass)): first the "before" selectors, then the
  // * forced ones, then the "after" ones. A planned break before an element
  // * stands right before it, and one after an element right after it.
  // * Returns the elements that get a break before them and after them,
  // * each in the order they were planned.
  _planForcedPageBreaks({ pageStarters, forcedPageStarters, pageEnders }) {
    const before = new Set();
    const after = new Set();

    // * Whether a break stands right before the element: the elements that
    // * do not take part in the flow (SCRIPT, TEMPLATE, display:none, ...)
    // * do not count (see _hasForcedPageBreakBefore).
    const hasBreakBefore = (element) => {
      if (before.has(element)) return true;
      let left = this._DOM.getLeftNeighbor(element);
      while (left && this._node.shouldSkipFlowElement(left, { context: '_planForcedPageBreaks' })) {
        if (before.has(left)) return true;
        left = this._DOM.getLeftNeighbor(left);
      }
      return this._node.isForcedPageBreak(left);
    };

    // * Whether a break stands right after the element, the same way (see
    // * getFlowRightNeighbor).
    const hasBreakAfter = (element) => {
      if (after.has(element)) return true;
      let right = this._DOM.getRightNeighbor(element);
      while (right) {
        if (before.has(right)) return true;
        if (!this._node.shouldSkipFlowElement(right, { context: '_planForcedPageBreaks' })) break;
        if (after.has(right)) return true;
        right = this._DOM.getRightNeighbor(right);
      }
      return this._node.isForcedPageBreak(right);
    };

    pageStarters.forEach(element => {
      const candidate = this._node.findBetterForcedPageStarter(element, this._contentFlow);
      this.strictAssert(candidate, 'findBetterForcedPageStarter should return an element. Returns:', candidate);
      // * A break inside a row of a table or a grid is not followed. The
      // * candidate climbs out of the row when the element starts it: then the
      // * break goes before the table or the grid.
      if (this._isPageBreakInRow(candidate, element)) return;
      // * Nested matches climb to the same candidate: plan only one break.
      if (hasBreakBefore(candidate)) return;
      before.add(candidate);
      this._debug._ && console.log('📄⤵️ pageStarters • break planned before', {candidate, element});
    });

    forcedPageStarters.forEach(element => {
      // ** A forced page break element inserted by hand into the code is left
      // ** as it is.
      if (this._node.isForcedPageBreak(element)) return;
      const candidate = this._node.findBetterForcedPageStarter(element, this._contentFlow);
      this.strictAssert(candidate, 'findBetterForcedPageStarter should return an element. Returns:', candidate);
      // * A break inside a row of a table or a grid is not followed.
      if (this._isPageBreakInRow(candidate, element)) return;
      // * A selector match at the start of the content is dropped, as for
      // * the "before" selectors: a break there would leave the first page
      // * empty. A selector says where chapters start, and the first one
      // * starts the document anyway. A planned break before it counts, as
      // * an inserted one would.
      const firstChildParent = this._node.findFirstChildParent(element, this._contentFlow) || element;
      if (this._node.isAfterContentFlowStart(firstChildParent, { breaksBefore: before })) return;
      // * A "before" selector may already have planned a break here.
      if (hasBreakBefore(candidate)) return;
      before.add(candidate);
      this._debug._ && console.log('📄⤵️⤵️ forcedPageStarters • break planned before', {candidate, element});
    });

    pageEnders.forEach(element => {
      const matched = element;
      const place = this._node.findLastChildParent(element, this._contentFlow) || element;
      // * A break inside a row of a table or a grid is not followed.
      if (this._isPageBreakInRow(place, matched)) return;
      // * If there are AFTER and BEFORE breaks - plan only one.
      // * Non-flow elements between them do not count.
      if (hasBreakAfter(place)) return;
      after.add(place);
      this._debug._ && console.log('📄⤴️ pageEnders • break planned after', {element: place});
    });

    return { before: [...before], after: [...after] };
  }

  // * Inserts the planned breaks (see _planForcedPageBreaks). Only writes.
  _insertForcedPageBreaks({ before, after }) {
    before.forEach(element => this._DOM.insertBefore(element, this._node.createForcedPageBreak()));
    after.forEach(element => this._DOM.insertAfter(element, this._node.createForcedPageBreak()));
  }

  // LEGACY(forced-breaks-one-pass): each break was checked and inserted in
  // one pass, so every check after an insert made the browser work out the
  // styles and the layout of the document again (see
  // _prepareForcedPageBreakElements). Not called; kept for reference.
  _prepareForcedPageBreakElementsInOnePass({ beforeSelectors, afterSelectors, forcedSelectors }) {
    // ** Must be called after _prepareNoHangingElements()

    const pageStarters = beforeSelectors.length
                       ? this._node.resolveConfigSelectorConstraints(beforeSelectors, this._contentFlow, 'pageStarters')
                       : [];
    const pageEnders = afterSelectors.length
                     ? this._node.resolveConfigSelectorConstraints(afterSelectors, this._contentFlow, 'pageEnders')
                     : [];
    // there's at least one element:
    const forcedPageStarters = this._node.resolveConfigSelectorConstraints(forcedSelectors, this._contentFlow, 'forcedPageStarters');

    // ** If the element is the FIRST child of nested FIRST children of a content flow,
    // ** we do not process it further for page breaks.
    // ** This ensures that page breaks are only made where they have not already been made for other reasons.
    // *** And consider that the first element is actually a service element ContentFlowStart.
    // ** The matches are grouped by selector, not in document order,
    // ** and nested matches can share the same first-child parent.
    // ** So check every element, not only the first one in the list.
    for (let i = pageStarters.length - 1; i >= 0; i -= 1) {
      if (this._startsContent(pageStarters[i])) {
        pageStarters.splice(i, 1);
      }
    }
    // ** If the element is the LAST child of nested LAST children of a content flow,
    // ** we do not process it further for page breaks.
    // ** This ensures that page breaks are only made where they have not already been made for other reasons.
    // *** And consider that the last element is actually a service element ContentFlowEnd.
    // ** As for the starters, the matches are grouped by selector, so the
    // ** element that ends the content may be anywhere in the list.
    // ** So check every element, not only the last one in the list.
    for (let i = pageEnders.length - 1; i >= 0; i -= 1) {
      if (this._endsContent(pageEnders[i])) {
        pageEnders.splice(i, 1);
      }
    }
    // LEGACY(page-break-edges): only the last match in the list was checked.
    // if (pageEnders.length) {
    //   const inspectedElement = pageEnders.at(-1);
    //   if (this._endsContent(inspectedElement)) {
    //     pageEnders.pop()
    //   };
    // }

    // * find all relevant elements and insert forced page break markers before them.
    pageStarters.length && pageStarters.forEach(element => {
      const candidate = this._node.findBetterForcedPageStarter(element, this._contentFlow);
      this.strictAssert(candidate, 'findBetterForcedPageStarter should return an element. Returns:', candidate);
      // * A break inside a row of a table or a grid is not followed. The
      // * candidate climbs out of the row when the element starts it: then the
      // * break goes before the table or the grid.
      if (this._isPageBreakInRow(candidate, element)) return;
      // * Nested matches climb to the same candidate: insert only one break.
      if (this._hasForcedPageBreakBefore(candidate)) return;
      this._DOM.insertBefore(candidate, this._node.createForcedPageBreak());
      this._debug._ && console.log('📄⤵️ pageStarters • inserted before', {candidate, element});
    });

    // * find all relevant elements and insert forced page break markers before them.
    forcedPageStarters && forcedPageStarters.forEach(element => {
      // ** If it is not a forced page break element inserted by hand into the code:
      if(!this._node.isForcedPageBreak(element)) {
        const candidate = this._node.findBetterForcedPageStarter(element, this._contentFlow);
        this.strictAssert(candidate, 'findBetterForcedPageStarter should return an element. Returns:', candidate);
        // * A break inside a row of a table or a grid is not followed.
        if (this._isPageBreakInRow(candidate, element)) return;
        // * A selector match at the start of the content is dropped, as for
        // * the "before" selectors: a break there would leave the first page
        // * empty. A selector says where chapters start, and the first one
        // * starts the document anyway. A marker put there by hand is a request
        // * for an empty page, and it is left as it is.
        if (this._startsContent(element)) return;
        // * A "before" selector may already have inserted a break here.
        if (!this._hasForcedPageBreakBefore(candidate)) {
          this._DOM.insertBefore(candidate, this._node.createForcedPageBreak());
          this._debug._ && console.log('📄⤵️⤵️ forcedPageStarters • inserted before', {candidate, element});
        }
      }
      // ** In other case we leave it as it is.
    });

    // * find all relevant elements and insert forced page break markers after them.
    pageEnders.length && pageEnders.forEach(element => {
      const lastChildParent = this._node.findLastChildParent(element, this._contentFlow)
      const matched = element;
      if (lastChildParent) {
        element = lastChildParent;
      }
      // * A break inside a row of a table or a grid is not followed.
      if (this._isPageBreakInRow(element, matched)) return;
      // If there are AFTER and BEFORE breaks - insert only one.
      // * Non-flow elements between them do not count.
      if (!this._node.isForcedPageBreak(this._node.getFlowRightNeighbor(element, 'pageEnders'))) {
        this._DOM.insertAfter(element, this._node.createForcedPageBreak());
        this._debug._ && console.log('📄⤴️ pageEnders • inserted after', {element});
      } // else pass
    });
  }

  _isPageBreakInRow(place, element) {
    // * A page break asked by the user for an element inside a row of a table
    // * or a grid is not followed (see isInsideTableOrGridRow): the user is told.
    if (!this._node.isInsideTableOrGridRow(place, this._contentFlow)) {
      return false;
    }
    this._node._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.pageBreakInRowIgnored,
      message: 'A page break inside a row of a table or a grid is not followed: a row is cut in all its columns at once.',
      element,
    });
    return true;
  }

  // * Whether the element starts the content: it is the first element of the
  // * content flow, or the first child of nested first children of it.
  // * The content flow starts with the service element ContentFlowStart, so
  // * the check looks for it right before the element.
  _startsContent(element) {
    const firstChildParent = this._node.findFirstChildParent(element, this._contentFlow) || element;
    return this._node.isAfterContentFlowStart(firstChildParent);
  }

  // * Whether the element ends the content: it is the last element of the
  // * content flow, or the last child of nested last children of it.
  // * The content flow ends with the service element ContentFlowEnd, so
  // * the check looks for it right after the element.
  _endsContent(element) {
    const lastChildParent = this._node.findLastChildParent(element, this._contentFlow) || element;
    // * Skip SCRIPT, TEMPLATE, display:none and other non-flow elements
    // * after the inspected element, as isAfterContentFlowStart() does at the start.
    return this._node.isBeforeContentFlowEnd(lastChildParent);
  }

  // LEGACY(forced-breaks-one-pass): used only by
  // _prepareForcedPageBreakElementsInOnePass; the plan checks the same way
  // in hasBreakBefore of _planForcedPageBreaks.
  _hasForcedPageBreakBefore(element) {
    // * Non-flow elements (SCRIPT, TEMPLATE, display:none, ...) do not count.
    let left = this._DOM.getLeftNeighbor(element);
    while (left && this._node.shouldSkipFlowElement(left, { context: '_hasForcedPageBreakBefore' })) {
      left = this._DOM.getLeftNeighbor(left);
    }
    return this._node.isForcedPageBreak(left);
  }

  _registerFirstPage() {
    this._registerPageStart({
      element: this._DOM.getElement(this._selector.contentFlowStart, this._contentFlow),
      context: 'register First Page',
    });
  }

  _isContentFlowShort() {
    const contentFlowEnd = this._DOM.getElement(this._selector.contentFlowEnd, this._contentFlow);
    const contentFlowBottom = this._node.getBottom(contentFlowEnd, this._root);
    const result = contentFlowBottom < this._referenceHeight;
    this._debug._ && result && console.log(`contentFlow (${contentFlowBottom}) fits on the page (${this._referenceHeight})`);
    return result;
  }

  _resolveForcedPBInsideContentFlow() {
    this._node.findAllForcedPageBreakInside(this._contentFlow)
      // * A break inside a row of a table or a grid is not followed.
      .filter(element => !this._isPageBreakInRow(element, element))
      .forEach(
        element => this._registerPageStart({ element, context: 'All Forced Page Break Inside _contentFlow' })
      );
  }

  async _calculatePageStarts() {

    // ✳️ register a FIRST page
    this._registerFirstPage();

    // ✴️ if contentFlow is less than one page
    if (this._isContentFlowShort()) {
      // In the case of a single page, we don't examine the contentFlow children.
      // Check for forced page breaks, and if they are, we register these pages.
      // If not - we'll have a single page.
      this._resolveForcedPBInsideContentFlow();
      return;
    }

    // ✳️ continue to analyze contentFlow children

    const content = this._node.getPreparedChildren(this._contentFlow);
    // * Very last is <html2pdf4doc-content-flow-end>: it ends the last page
    // * (see _resolvePageEnds).
    this._contentFlowEnd = content.at(-1);

    this._debug._ && console.groupCollapsed('%c🚸 children(contentFlow)', CONSOLE_CSS_LABEL_PAGES);
    this._debug._ && console.log(content);
    this._debug._ && console.groupEnd('%c🚸 children(contentFlow)', CONSOLE_CSS_LABEL_PAGES);

    // * The progress of the layout is measured by the height of the content
    // * flow before the layout (see progress.js). The layout changes it a
    // * little, by cutting and reducing elements: the progress is approximate.
    this._node._context?.progress.startLayout({
      contentHeight: this._DOM.getElementOffsetHeight(this._contentFlow),
      pageHeight: this._referenceHeight,
    });

    await this._parseNodes({
      array: content
    });
  }

  _resolvePageEnds() {
    for (let i = 1; i < this.pages.length; i += 1) {
      const prev = this.pages[i - 1];
      const curr = this.pages[i];
      prev.pageEnd = curr.prevPageEnd;
      // * For the last page, there is no previously marked pageEnd.
    }
    // * For the last page:
    this.pages[this.pages.length - 1].toResetBottom = this._findLastFlowElement();
    this.pages[this.pages.length - 1].pageEnd = this._contentFlowEnd;
  }

  _findLastFlowElement() {
    // * The last visible (!) content flow child, to reset its bottom margin
    // * (see _preventPageOverflow in preview.js): at the end of the document
    // * the margin separates the content from nothing, and it may push the
    // * end of the content past the bottom of the last page.
    // * It is found after the layout, not before it: a split element may
    // * have new parts after it (a table keeps the original as its first
    // * part), and then the last part ends the document.
    // * The elements that are not in the flow (display: none, SCRIPT and so
    // * on) are skipped, by the same rules as for the children of the flow.
    if (!this._contentFlowEnd) return undefined;
    let element = this._DOM.getLeftNeighbor(this._contentFlowEnd);
    while (element && this._node.shouldSkipFlowElement(element, { context: 'last flow element' })) {
      element = this._DOM.getLeftNeighbor(element);
    }
    return element || undefined;
  }

  /**
   * How much room a no-hanging atomic element leaves under itself when it
   * moves to the next page, so that it is not the last element there.
   *
   * A no-hanging element must be followed on its page by the start of the
   * content after it: the first lines of a text, or a whole atomic element.
   * On the new page the element may be reduced to make room for that start,
   * by the same rules as any reduction (see canReduceBlockIntoSpace). Only
   * when even this is not allowed would the element be the last one on the
   * new page too, and then moving it helps nothing.
   *
   * The start is known for text and for an atomic element. Other content,
   * such as a table, is taken to fit under the element as it is.
   *
   * @param {Object} params
   * @param {Element} params.element
   * @param {Element} [params.nextElement] - the content after the element
   * @param {number} params.height - the height of the element as it is
   * @param {number} params.width - its width
   * @param {number} params.room - the height of the new page for it
   * @returns {((freeSpace: number) => number)|null} null when the no-hanging
   *   rule gives no reason to move the element: it is not no-hanging, it
   *   already starts its page, or it would be the last element on the new
   *   page too. Otherwise a function that gives the height to keep free under
   *   the element, for the space that is free under it on the new page at its
   *   own height. The text after the element is measured only when that space
   *   may be too small for it.
   */
  _getRoomToKeepUnderNoHanging({ element, nextElement, height, width, room }) {
    if (!this._node.isNoHanging(element) || this.pages.at(-1).pageStart === element || !nextElement) {
      return null;
    }
    const pageHeight = Math.min(height, room);
    const bottom = this._node.getBottom(element, this._root);
    const canMoveWith = start => pageHeight + start <= room || this._node.canReduceBlockIntoSpace({
      space: room - start,
      height,
      fullWindow: room,
      width,
      fullWidth: this._referenceWidth,
      element,
    });
    if (this._node.getAtomicType(nextElement)) {
      const gap = this._node.getTop(nextElement, this._root) - bottom;
      const nextHeight = this._DOM.getElementOffsetHeight(nextElement);
      // * The next element may be reduced into the room left under this one.
      if (this._node.canReduceBlockIntoSpace({
        space: room - pageHeight - gap,
        height: nextHeight,
        fullWindow: room,
        element: nextElement,
      })) {
        return () => 0;
      }
      const start = gap + nextHeight;
      return canMoveWith(start) ? () => start : null;
    }

    const most = this._node.getFirstPieceBottom(nextElement, this._root, { atMost: true });
    if (most === null) {
      return pageHeight < room ? () => 0 : null;
    }
    const mostStart = most - bottom;
    let measured;
    const measure = () => measured ??= this._node.getFirstPieceBottom(nextElement, this._root) - bottom;
    // * Even the most room that the start can take fits under the element, so
    // * the element moves. The text is measured only if the space under the
    // * element turns out smaller, such as under headings that move with it.
    if (pageHeight + mostStart <= room) {
      return freeSpace => freeSpace >= mostStart ? 0 : measure();
    }
    const start = measure();
    return canMoveWith(start) ? () => start : null;
  }

  /**
   * Places an atomic element that is not an image itself and does not fit
   * in the space left on the page (see getAtomicType), such as an empty box
   * with a set height, a block with a set height and content, or a block
   * that the user does not allow to split.
   * The rules depend on its type (see canReduceBlockIntoSpace):
   * - the block is reduced into the space left, and the next element starts
   *   the next page;
   * - otherwise it moves to the next page, with the elements that must stay
   *   with it, such as a heading, and it is reduced if it does not fit in the
   *   room it has there, under those elements.
   * The block is reduced with a CSS transform in a wrapper of the reduced
   * height. Its height here includes the space to the next element.
   * On the next page, a block wider than the page is reduced to fit its
   * width too, keeping its proportions.
   * The type is the type of the element (see getAtomicType), or the one
   * that the caller gives: an element that has nothing to split by and no
   * type is placed as an `unimplemented` one (see _parseNode).
   * Returns the scale the block was reduced with, or null when it was not
   * reduced.
   * In a figure with its caption, only the image is reduced (see
   * getReducedPart), and the rules count the image and the space left for
   * it under the caption and frames. In a figure with several images, the
   * images of the figure above the block on this page are reduced with it,
   * with one scale (see getFigureImagesAbove).
   */
  _placeWholeBlock({ currentElement, nextElement, currentElementTop, nextElementTop, tailBelow = 0, kind = this._node.getAtomicType(currentElement) }) {

    // * The bottom edges of the parents below the block, when it is their
    // * last child (tailBelow), end on the page of the block, under it: the
    // * block has the room above them, on this page and on the next one.
    // * So do the margins that its parents will hold under the reduced block
    // * (see getSpaceKeptUnderReducedElement). A parent with a bottom edge
    // * holds them already, and they are a part of tailBelow.
    tailBelow = Math.max(tailBelow, this._node.getSpaceKeptUnderReducedElement(currentElement));
    const availableSpace = this.pages.at(-1).pageBottom - currentElementTop - tailBelow;
    // * With the space below the block, for the log, and for
    // * applyScaleWithWrapperLegacy.
    const currentElementContextualHeight = nextElementTop - currentElementTop;
    // * The height of the block, without the space below it. A reduced
    // * block ends its page: on this page, the next element starts a new
    // * page, and on the next page, the block is reduced to the room of the
    // * page. The space below a block at the end of a page takes no room, as
    // * for any element there (see the fit of an element by its own bottom
    // * in _parseNode), so it is not reduced with the block. The wrapper
    // * keeps that space below it (see wrapReducedElement).
    // * Measured exactly: a block 500.016px high does not fit a room of
    // * 500px, and offsetHeight gives 500 for it.
    const currentElementHeight = this._node.getUntransformedHeight(currentElement);

    // * The part that is reduced: the block itself, or only its image
    // * (see getReducedPartExact). The rest of the block keeps its height.
    const part = this._node.getReducedPartExact(currentElement, currentElementHeight);
    const isWhole = !part.isImage;
    // * The images of the same figure above the block on this page.
    const above = this._node.getAtomicType(currentElement) === 'media'
      ? this._node.getFigureImagesAbove(currentElement, this._root, this.pages.at(-1).pageTop)
      : [];
    const aboveHeight = above.reduce((sum, image) => sum + image.height, 0);

    const availableSpaceFactor = (availableSpace - part.fixed + aboveHeight) / (part.height + aboveHeight);
    // * A block wider than a page is reduced to fit its width in any case.
    const currentElementWidth = this._DOM.getElementBCR(part.target).width;
    const widthFactor = Math.min(1, this._referenceWidth / currentElementWidth);

    this._debug._parseNode && console.log(
      '\n🥁 currentElementTop', currentElementTop,
      '\n🥁 pageBottom', this.pages.at(-1).pageBottom,
      '\n🥁 availableSpace', availableSpace,
      '\n🥁 currentElementContextualHeight', currentElementContextualHeight,
      '\n🥁 currentElementHeight', currentElementHeight,
      '\n🥁 availableSpaceFactor', availableSpaceFactor,
    );

    this.strictAssert(availableSpaceFactor < 1);

    // * transform affects only the drawing: the element is wrapped, so that
    // * the layout gets its reduced height (see wrapReducedElement).
    // * Returns the note that replaced the element, if its place did not
    // * get smaller (see replaceUnreducedElement).
    const applyScaleWithWrapper = (scale) => {
      const scaledHeight = Math.max(0, Math.trunc(currentElementHeight * scale));
      let place = this._DOM.getParentNode(currentElement);
      if (place && this._node.isNeutral(place)) {
        this._node.setReductionScale(currentElement, scale, `${this._node.getHorizontalAlignment(currentElement) * 100}% 0`);
        this._DOM.setStyles(place, { height: `${scaledHeight}px` });
      } else {
        place = this._node.wrapReducedElement(currentElement, { scale, height: scaledHeight });
      }
      // * The element may already start a page, such as a block whose top
      // * edge was cut off. The page starts at its wrapper: a page break
      // * inside the fixed height of the wrapper does not move what follows.
      this._movePageStart(currentElement, place);
      return this._node.replaceUnreducedElement({ element: currentElement, place, height: scaledHeight });
    };
    // LEGACY(reduced-wrapper): not called; replaced by applyScaleWithWrapper
    // above. It was a copy of the wrapper of fitElementWithinHeight (see
    // wrapReducedElementLegacy in fitters.js), and it scaled the block with
    // the space below it (currentElementContextualHeight).
    const applyScaleWithWrapperLegacy = (scale) => {
      const topBefore = this._DOM.getElementBCR(currentElement).top;
      // * Scaled from the point that keeps its alignment in its parent
      // * (see getHorizontalAlignment).
      this._DOM.setStyles(currentElement, {
        'transform': `scale(${scale})`,
        'transform-origin': `${this._node.getHorizontalAlignment(currentElement) * 100}% 0`,
      });
      // transform affects only visuals; wrap to make layout height reflect the scaled size.
      // Mirrors fitElementWithinHeight in fitters.js so we can reuse/commonize later. TODO: extract.
      // * Returns the note that replaced the element, if its place
      // * did not get smaller (see replaceUnreducedElement).
      const scaledHeight = Math.max(0, Math.trunc(currentElementContextualHeight * scale));
      let place = this._DOM.getParentNode(currentElement);
      if (place && this._node.isNeutral(place)) {
        this._DOM.setStyles(place, { height: `${scaledHeight}px` });
      } else {
        place = this._node.createNeutral();
        this._DOM.setStyles(place, {
          display: 'inline-block',
          verticalAlign: 'top',
          width: '100%',
          height: `${scaledHeight}px`,
        });
        this._DOM.wrap(currentElement, place);
        // * The wrapper keeps the space above the element, which its top
        // * margin no longer gives inside the wrapper.
        this._node.keepSpaceAboveReducedElement(currentElement, place, topBefore);
      }
      return this._node.replaceUnreducedElement({ element: currentElement, place, height: scaledHeight });
    };
    // * Returns the note that replaced the block, if any. A note that
    // * replaced the image stands inside the block, and the block stays.
    const reduce = (scale) => {
      if (isWhole) {
        return applyScaleWithWrapper(scale);
      }
      this._node.fitElementWithinHeight(part.target, Math.max(0, Math.trunc(part.height * scale)));
      return null;
    };

    // Try to fit currentElement into the remaining space
    // on the current(last) page (availableSpace).
    // * The same rules as for images above.
    const noScaleStart = this._node.isNoScaleBlock(currentElement)
      ? this._node.findNoScalePageStart(currentElement, this.pages.at(-1)?.pageStart, this._root)
      : null;
    // * Whether the block stays is decided by the block alone. The images
    // * of the figure above it only share the reduction.
    // * A block that starts the document stays on page 1 too, whatever the
    // * rules say: nothing stands before it, so moving it on would leave an
    // * empty page. It does not fit there when it has a margin above it, such
    // * as one that falls out of a web component.
    const startsDocument = !noScaleStart && this.pages.length === 1
      && availableSpace > part.fixed && this._node.isAfterContentFlowStart(currentElement);
    // * A no-hanging block moves on, even if it could be reduced to stay here,
    // * when on the new page it is not the last element.
    const roomToKeepUnder = startsDocument ? null : this._getRoomToKeepUnderNoHanging({
      element: currentElement,
      nextElement,
      height: currentElementHeight * widthFactor,
      width: currentElementWidth,
      room: this._referenceHeight - tailBelow,
    });
    if (startsDocument || roomToKeepUnder === null && this._node.canReduceBlockIntoSpace({
      space: availableSpace - part.fixed,
      height: part.height,
      fullWindow: this._referenceHeight - part.fixed - tailBelow,
      width: currentElementWidth,
      fullWidth: this._referenceWidth,
      kind,
      element: currentElement,
      isBestWindow: noScaleStart?.isBestWindow,
    })) {
      this._debug._parseNode && console.log(
        '🥁 availableSpaceFactor > 0.8: ', availableSpaceFactor
      );
      // * The rules for its type allow this reduction, see
      // * canReduceBlockIntoSpace.
      this._reduceFigureImages(above, availableSpaceFactor);
      const scale = Math.min(availableSpaceFactor, widthFactor);
      reduce(scale);
      // and start a new page with the next element:
      this._registerPageStartAfterReduction({
        nextElement,
        context: 'IMMEDIATELY scale currentElement to the remaining space; availableSpaceFactor > 0.8; currentElement.style.height'
      });
      this._node.markProcessed(currentElement, `processed as a image, has been scaled down within 20%, the next one starts a new page`);
      this._node.markProcessed(nextElement, `the previous one was scaled down within 20%, and this one starts a new page.`);
      this._debug._parseNode && console.log('%c END _parseNode (has height & scale)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd();
      return scale;
    }

    // * Otherwise the element is placed on the next page.
    // * Elements that must stay with this one, such as a heading, may move
    // * to the next page with it and start it. The element is reduced if it
    // * does not fit in the room it has there, under those elements,
    // * as images are (see above). The room is found from the element that
    // * will start the next page, before the element is wrapped for the
    // * reduction: the page is registered after that, so that it starts
    // * at the wrapper, not inside it.
    const nextPageStart = noScaleStart
      ? noScaleStart.pageStart
      : this._node.findBetterPageStart(currentElement, this.pages.at(-1)?.pageStart, this._root);
    const roomOnNextPage = this._referenceHeight
      - (currentElementTop - this._node.getTop(nextPageStart, this._root))
      - tailBelow;
    // * A block wider than a page is reduced to fit its width too,
    // * keeping its proportions.
    // * When the caption and frames leave no room for the image there,
    // * the whole block is reduced.
    // * A no-hanging block leaves room under itself for the start of the
    // * content after it (see _getRoomToKeepUnderNoHanging).
    const nextPageFactor = Math.min(
      (roomOnNextPage - part.fixed
        - (roomToKeepUnder?.(roomOnNextPage - part.fixed - part.height) || 0)) / part.height,
      widthFactor,
    );
    let note = null;
    let scale = null;
    if (!(nextPageFactor > 0) && !isWhole) {
      this._node.markProcessed(currentElement, `processed as a image, has been scaled down, and starts new page`);
      scale = Math.min(
        roomOnNextPage / currentElementHeight,
        this._referenceWidth / this._DOM.getElementBCR(currentElement).width,
      );
      note = applyScaleWithWrapper(scale);
    } else if (nextPageFactor < 1) {
      this._debug._parseNode && console.log(
        '🥁 nextPageFactor < 1: ', nextPageFactor
      );
      this._node.markProcessed(currentElement, `processed as a image, has been scaled down, and starts new page`);
      scale = nextPageFactor;
      note = reduce(nextPageFactor);
    }

    this._debug._parseNode && console.log(
      '🥁 _registerPageStart', currentElement
    );
    // * A note that replaced the element stands in its place.
    const placed = note || currentElement;
    const wrapper = this._DOM.getParentNode(placed);
    this._registerPageStart(noScaleStart
      ? {
        // * The element itself starts the page: start at its wrapper, if it got one.
        element: (nextPageStart === currentElement && this._node.isNeutral(wrapper))
          ? wrapper
          : nextPageStart,
        context: 'no-scale element with height starts new page'
      }
      : {
        element: placed,
        improveResult: true,
        context: 'has height & processed "as a image", and starts new page'
      });

    this._node.markProcessed(currentElement, `processed as a image, starts new page`);
    this._debug._parseNode && console.log('%c END _parseNode (has height & put on next page)', CONSOLE_CSS_END_LABEL);
    this._debug._parseNode && console.groupEnd();
    return scale;
  }

  /**
   * Reduces the images of a figure above a block on this page with the
   * scale of the block (see getFigureImagesAbove).
   * Such an image may start the page, and the page is already registered at
   * it. A reduced image is wrapped (see fitElementWithinHeight), and a page
   * that started inside the wrapper would be broken inside it, so the start
   * of the page moves to the wrapper. The top of the page does not change.
   */
  _reduceFigureImages(images, scale) {
    images.forEach(({ target, height }) => {
      const wrapper = this._node.fitElementWithinHeight(target, Math.trunc(height * scale));
      const page = this.pages.at(-1);
      if (wrapper && wrapper.contains(page.pageStart)) {
        this._node.unmarkPageStart(page.pageStart);
        page.pageStart = wrapper;
        this._node.markPageStart(wrapper, this.pages.length);
      }
    });
  }

  /**
   * Cuts off a block the padding and border that are too tall for a page (see
   * findEdgeToCut): above the content first, then the block is laid out again
   * without it, and the edge below the content is looked at then.
   *
   * With `keepsWhole`, a block whose both edges are too tall around content
   * that cannot be split is not cut: there is nothing to lay out apart from
   * them.
   *
   * The arguments are those of _parseNode for the block.
   *
   * @returns {Promise<{ isDone: boolean, hasNothingToSplit: boolean }>}
   *   isDone: an edge was cut off, and the block is laid out
   */
  async _cutOversizedEdge({
    isFirstChild, isLastChild, previousElement, currentElement, nextElement,
    arrayTopParent, arrayBottomParent, tailBelow, keepsWhole = true,
  }) {
    const [top, bottom] = ['top', 'bottom'].map(side => this._node.findEdgeToCut(currentElement, {
      side,
      // * The whole page: the edges of the parents are counted when the
      // * parents are looked at, and their margins can be broken at.
      room: this._referenceHeight,
      fullWidth: this._referenceWidth,
      root: this._root,
    }));
    const hasNothingToSplit = keepsWhole && Boolean(top?.unsplittable && bottom);
    if (hasNothingToSplit) {
      return { isDone: false, hasNothingToSplit };
    }
    const piece = top && this._cutEdge(top.wrappers, 'top');
    if (piece) {
      await this._parseNode({
        isFirstChild: false,
        isLastChild,
        previousElement: piece,
        currentElement,
        nextElement,
        arrayTopParent,
        arrayBottomParent,
      });
      this._debug._parseNode && console.log('%c END _parseNode (top edge cut off)', CONSOLE_CSS_END_LABEL);
      return { isDone: true, hasNothingToSplit };
    }
    const tail = !top && bottom && this._cutEdge(bottom.wrappers, 'bottom');
    if (tail) {
      // * The piece is the last one now: the block is laid out before it.
      await this._parseNode({
        isFirstChild,
        isLastChild: false,
        previousElement,
        currentElement,
        nextElement: tail,
        arrayTopParent,
        arrayBottomParent: undefined,
      });
      this._placeBottomEdgePiece({ piece: tail, nextElement, tailBelow });
      this._debug._parseNode && console.log('%c END _parseNode (bottom edge cut off)', CONSOLE_CSS_END_LABEL);
      return { isDone: true, hasNothingToSplit };
    }
    return { isDone: false, hasNothingToSplit };
  }

  /**
   * Cuts the padding and border of one side off a block, and off the wrappers
   * in it that begin or end with its content, into a piece of their own (see
   * findEdgeToCut). Returns the piece, or null when an edge stays on the
   * block: a style of the document that beats the cut, such as `!important`
   * in the style attribute, keeps it in both places.
   *
   * The piece is a copy of the wrappers without their content, one in
   * another, before the block or after it. The piece above the content is
   * placed at once, and the next page starts with the block.
   */
  _cutEdge(wrappers, side) {
    const isTop = side === 'top';
    const cutOnBlock = isTop ? 'cleanTopCut' : 'cleanBottomCut';
    const block = wrappers[0];
    const copies = wrappers.map(wrapper => this._node.createSliceWrapper(wrapper));
    copies.forEach((copy, index) => {
      isTop ? this._node.markCleanBottomCut(copy) : this._node.markCleanTopCut(copy);
      index && this._DOM.insertAtEnd(copies[index - 1], copy);
    });
    const piece = copies[0];
    isTop ? this._DOM.insertBefore(block, piece) : this._DOM.insertAfter(block, piece);
    wrappers.forEach(wrapper => isTop
      ? this._node.markCleanTopCut(wrapper)
      : this._node.markCleanBottomCut(wrapper));
    const edgeStays = wrappers.some(wrapper => {
      const style = this._DOM.getComputedStyle(wrapper);
      return isTop
        ? parseFloat(style.paddingTop) || parseFloat(style.borderTopWidth)
        : parseFloat(style.paddingBottom) || parseFloat(style.borderBottomWidth);
    });
    if (edgeStays) {
      wrappers.forEach(wrapper => this._node.clearMark(wrapper, cutOnBlock));
      this._DOM.removeNode(piece);
      return null;
    }
    return isTop ? this._placeTopEdgePiece({ piece, block }) : piece;
  }

  /**
   * Places the piece cut off above a block, and starts the next page with the
   * block. Returns the piece, or its wrapper.
   *
   * A piece that does not fit in the space left on the page is reduced into
   * that space when an image would be: the piece holds no content, and a
   * page of its own would be spent on an empty box. It gets narrower too,
   * since it keeps its proportions.
   *
   * Otherwise, or with _reduceTopEdgePieceIntoSpaceLeft off, the piece is
   * placed as a block that cannot be split. It is reduced only when it is
   * taller than a page. The elements that must stay with the
   * block, such as a heading, move with the piece when it fits under them.
   * For a piece taller than a page, which is reduced anyway, they move with
   * it when they leave more than half of a page. Otherwise they stay where
   * they are: the geometry comes first.
   */
  _placeTopEdgePiece({ piece, block }) {
    // * A page that started with the block starts with the piece now.
    if (this.pages.at(-1).pageStart === block) {
      this._movePageStart(block, piece);
    }

    let scale = null;
    if (this._node.getBottom(piece, this._root) > this.pages.at(-1).pageBottom) {
      const pieceTop = this._node.getTop(piece, this._root);
      if (this._reduceTopEdgePieceIntoSpaceLeft && this._node.canReduceBlockIntoSpace({
        space: this.pages.at(-1).pageBottom - pieceTop,
        height: this._node.getUntransformedHeight(piece),
        fullWindow: this._referenceHeight,
        width: this._DOM.getElementBCR(piece).width,
        fullWidth: this._referenceWidth,
        kind: 'media',
        element: piece,
      })) {
        scale = this._placeWholeBlock({
          currentElement: piece,
          nextElement: block,
          currentElementTop: pieceTop,
          nextElementTop: this._node.getTop(block, this._root),
          kind: 'media',
        });
        return this._finishTopEdgePiece({ piece, block, scale });
      }
      const pageStart = this._node.findBetterPageStart(piece, this.pages.at(-1).pageStart, this._root);
      const roomUnderElementsBefore = this._referenceHeight
        - (pieceTop - this._node.getTop(pageStart, this._root));
      // * With the margins between the wrappers, which the piece keeps.
      const height = this._DOM.getElementOffsetHeight(piece);
      const isTallerThanPage = height > this._referenceHeight;
      const takesElementsBefore = isTallerThanPage
        ? roomUnderElementsBefore > this._referenceHeight / 2
        : height <= roomUnderElementsBefore;
      if (!takesElementsBefore) {
        this._registerPageStart({ element: piece, context: 'the piece of a top edge takes a page of its own' });
      }
      if (takesElementsBefore || isTallerThanPage) {
        scale = this._placeWholeBlock({
          currentElement: piece,
          nextElement: block,
          currentElementTop: pieceTop,
          nextElementTop: this._node.getTop(block, this._root),
          // * Never reduced into the space left: the piece takes a page.
          kind: 'unimplemented',
        });
      }
    }

    return this._finishTopEdgePiece({ piece, block, scale });
  }

  /** Starts the next page with the block, after its top piece is placed. */
  _finishTopEdgePiece({ piece, block, scale }) {
    // * A reduced piece is wrapped: a page starts at the wrapper, not inside it.
    const placed = this._getPlacedPiece(piece);
    this._node.markProcessed(piece, 'the piece of a top edge');
    this._registerPageStart({ element: block, context: 'the block whose top edge was cut off' });
    this._reportEdgeCut('top', piece, scale);
    return placed;
  }

  /**
   * Places the piece cut off below a block, after the block is laid out. It
   * stays where it is when it fits, and takes the next page otherwise. It is
   * reduced only when it is taller than a page.
   */
  _placeBottomEdgePiece({ piece, nextElement, tailBelow }) {
    let scale = null;
    if (this._node.getBottom(piece, this._root) + tailBelow > this.pages.at(-1).pageBottom) {
      this._registerPageStart({ element: piece, context: 'the piece of a bottom edge takes a page of its own' });
      // * With the margins between the wrappers, which the piece keeps.
      if (this._DOM.getElementOffsetHeight(piece) > this._referenceHeight - tailBelow) {
        scale = this._placeWholeBlock({
          currentElement: piece,
          nextElement,
          currentElementTop: this._node.getTop(piece, this._root),
          nextElementTop: this._node.getTop(nextElement, this._root),
          tailBelow,
          kind: 'unimplemented',
        });
      }
    }
    this._getPlacedPiece(piece);
    this._node.markProcessed(piece, 'the piece of a bottom edge');
    this._registerPageStartAfterReduction({ nextElement, context: 'after the piece of a bottom edge' });
    this._reportEdgeCut('bottom', piece, scale);
  }

  /** The piece, or its wrapper when it was reduced; a page starts there. */
  _getPlacedPiece(piece) {
    const parent = this._DOM.getParentNode(piece);
    if (!this._node.isNeutral(parent)) return piece;
    this._movePageStart(piece, parent);
    return parent;
  }

  _reportEdgeCut(side, piece, scale) {
    this._node._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.oversizedEdgeMitigated,
      message: `The ${side} padding or border of a block is too tall to share a page with its content, so it was cut off into a separate piece.`,
      element: piece,
      scale,
    });
  }

  /** Moves the start of a page from one element to another at the same place. */
  _movePageStart(from, to) {
    const index = this.pages.findIndex(page => page.pageStart === from);
    if (index === -1) return;
    this._node.unmarkPageStart(from);
    this.pages[index].pageStart = to;
    this._node.markPageStart(to, index + 1);
  }

  /**
   * Starts a new page with the element after a block that stays on this
   * page, unless that element now fits under the block.
   *
   * The block is here because the element after it did not fit on the page.
   * A block reduced into the space left ends at the bottom of the page, and
   * the next element starts a new page. But a block wider than the page is
   * reduced to the width of the page in any case. When that makes it lower
   * than the space left, the rest of the page stays free, and the elements
   * after the block may fit there. Then no page is started here, and the
   * next element is laid out as usual: if it does not fit in the rest of
   * the page, it is cut or moved by its own rules, like any element near
   * the bottom of a page.
   */
  _registerPageStartAfterReduction({ nextElement, context }) {
    if (this._node.getTop(nextElement, this._root) < this.pages.at(-1).pageBottom) {
      return;
    }
    this._registerPageStart({ element: nextElement, type: 'next', context });
  }

  /**
   * Reduces each atomic element (see getAtomicType) that is still wider
   * than a page to fit the width of the page, keeping its proportions.
   *
   * An element that does not fit on a page by its height is placed by the
   * rules of its type, which count its width too (see
   * canReduceBlockIntoSpace), so it is already as wide as the page at most.
   * This pass is for the others: an element that fits by its height, an
   * element inside a block that fits as a whole, whose children the layout
   * does not visit, and any element of a document shorter than a page.
   * It runs after the pages are found: an element only gets lower here, so
   * what follows it moves up on the same page, and every page still fits.
   *
   * The element is reduced with a CSS transform in a wrapper (see
   * fitElementWithinHeight). A media element is reduced by itself, without
   * its wrappers and its caption, as in the other cases (see
   * getReducedPart). Elements that are cut, such as a wide table, are not
   * changed, but the atomic elements in them are.
   */
  _fitWideAtomicElements() {
    const limit = this._referenceWidth + 1;
    const fitted = [];
    // * The width is checked first: it is the cheapest check, and few
    // * elements are wider than a page. The elements come in the order of
    // * the document, so an outer element is fitted before its children.
    // * The width is the drawn one, with the content that goes past the box,
    // * such as the shadow tree of a shadow host (see getDrawnWidth).
    [...this._DOM.getAll('*', this._contentFlow)]
      .filter(element => this._node.getDrawnWidth(element) > limit)
      .forEach(element => {
        if (fitted.some(outer => outer.contains(element))) return;
        if (!this._node.getAtomicType(element)) return;
        const { target } = this._node.getReducedPart(element);
        const width = this._node.getDrawnWidth(target);
        if (!(width > limit)) return;
        // * The element is reduced to the room its wrapper gets: the wrapper
        // * is as wide as the content of the parent (see wrapReducedElement),
        // * which may be narrower than the page, and it clips the layout at
        // * its width. An inline parent has no width of its own: then the
        // * room is the page.
        const room = Math.min(this._referenceWidth, this._node.getContentWidth(this._DOM.getParentNode(target)) || Infinity);
        const height = this._DOM.getElementOffsetHeight(target);
        this._node.fitElementWithinHeight(target, Math.trunc(height * room / width));
        fitted.push(element);
      });
    this._debug._ && fitted.length && console.log('fitted to the width of a page', fitted);
  }

  /**
   * Reduces a media element to fit the given height and the width of a page.
   * The media is scaled with a CSS transform in a wrapper of the reduced
   * height (see fitElementWithinHeight), and its own size is not changed.
   * A new size set in the `style` attribute would lose to the styles of the
   * document that set the size with `!important` or a minimum height, and
   * an SVG without a viewBox would be cut, not scaled, by a new size.
   * An SVG is scaled through its wrapper, since an SVG element has no
   * layout offsets (see getMediaBox).
   * Returns the wrapper, or null if nothing was reduced.
   */
  _fitMediaElement({ currentImage, height, width, vspace }) {
    const ratio = Math.min(vspace / height, this._referenceWidth / width, 1);
    return this._node.fitElementWithinHeight(currentImage, Math.trunc(height * ratio));
  }

  _registerPageStart({
      element,
      improveResult = false,
      type = 'current',
      context = ''
    }) {
    this._debug._registerPageStart && console.log(
      `%c📍`, "background:yellow;font-weight:bold",
      '\n  improveResult:', improveResult,
      '\n  passed pageStart:', element,
      '\n  context:', context,
    );

    // ✴️ skip for content flow end
    if (type === 'next' && this._node.isContentFlowEnd(element)) {
      this._debug._parseNode && console.log(
        `🏁 [registerAsPageStart] reaches the ContentFlowEnd element}. SKIP registering.`,
        element);
      return
    }

    // ✴️ skip for already registered page
    if (this._node.isPageStart(element)) {
      this._debug._registerPageStart && console.warn(
        '🚨 [_registerPageStart] pageStart candidate is already PageStartElement, return',
        element);
      return
    };

    if (this._node.isIgnorableSpacerParagraph(element)) {
      this._debug._registerPageStart && console.log(`🚩 [registerAsPageStart] pageStart candidate is an ignorable spacer paragraph. SKIP registering.`, element);
      // Register deferred DOM write: this paragraph is ignored as page-start and hidden later in Preview.
      this._mutationQueue?.enqueue(
        createHideIgnorableSpacerParagraphMutation({ DOM: this._DOM, element })
      );
      return
    }

    let pageStart = element;

    if (improveResult) {
      this._debug._registerPageStart && console.log('[_registerPageStart] improve result:')
      pageStart = this._node.findBetterPageStart(
        pageStart,
        this.pages.at(-1)?.pageStart,
        this._root,
        this._referenceHeight
      )
    }

    if (!this._DOM.getElementOffsetParent(pageStart)) {
      this._debug._registerPageStart && console.warn(
        '🚨 pageStart has no offsetParent. Check the caller.',
        pageStart,
      );
    }

    const pageStartTopInfo = this._node.getPageStartTopInfo(pageStart, this._root);
    const pageTop = pageStartTopInfo?.top;
    const pageBottom = pageTop + this._referenceHeight;
    const prevPageEnd = this._DOM.getLeftNeighbor(pageStart);
    this.pages.push({
      pageStart: pageStart,
      pageBottom: pageBottom,
      pageTop: pageTop,
      pageTopAnchor: pageStartTopInfo?.anchor || null,
      prevPageEnd: prevPageEnd,
    });
    this._node.markPageStart(pageStart, this.pages.length);
    this._node._context?.progress.pageRegistered({ page: this.pages.length, pageBottom });
    this._debug._registerPageStart && console.log(
      `%c📍register page ${this.pages.length}`, "background:yellow;font-weight:bold",
      '\n  improved result:', improveResult,
      '\n  pageTop:', pageTop,
      '\n  pageBottom:', pageBottom,
      '\n  pageStart:', pageStart,
      '\n  pageTopAnchor:', pageStartTopInfo?.anchor || null,
    );
  }

  // * _parseNodes and _parseNode are async only to pause for the progress
  // * of the layout (see progress.js): the pause comes after an element,
  // * when a new page was registered while it was parsed. The pause lets
  // * the browser redraw the page and send out the progress. The decisions
  // * of the layout do not depend on it.
  async _parseNodes({
    previous,
    next,
    array,
    arrayTopParent,
    arrayBottomParent,
  }) {
    this._debug._parseNodes && console.log('🔵 _parseNodes', {array, arrayTopParent, arrayBottomParent});

    for (let i = 0; i < array.length; i++) {
      const currentElement = array[i];
      const isFirstChild = i === 0;
      const isLastChild = i === array.length - 1;

      // * First and last children inherit the parent as the page anchor when possible
      // *** Here we throw from above or reset for non-edge ones.
      const _topParent = isFirstChild ? arrayTopParent : undefined;
      const _bottomParent = (isLastChild && arrayBottomParent) ? arrayBottomParent : undefined;

      await this._parseNode({
        previousElement: array[i - 1] || previous,
        currentElement,
        nextElement: array[i + 1] || next,
        isFirstChild,
        isLastChild,
        arrayTopParent: _topParent, // provided only for boundary children where the wrapper matters
        arrayBottomParent: _bottomParent, // provided only for boundary children where the wrapper matters
      });

      const pause = this._node._context?.progress.pauseIfDue();
      pause && await pause;
    }
  }

  // 📍
  async _parseNode({
    isFirstChild,
    isLastChild,
    previousElement,
    currentElement,
    nextElement,
    arrayTopParent,
    arrayBottomParent,
  }) {
    const consoleMark = ['%c[_parseNode]\n', 'color:white;',]

    this._debug._parseNode && console.groupCollapsed(
      `%c_parseNode`, CONSOLE_CSS_PRIMARY_PAGES,
      `${isFirstChild && isLastChild ? '★ [first+last]' : isFirstChild ? '★ [first]' : isLastChild ? '★ [last]' : '<- regular ->'}`,
      '📄', this.pages.length,
        { currentElement },
      );

    this._debug._parseNode && console.log(
      {
        previousElement,
        currentElement,
        nextElement,
        isFirstChild,
        isLastChild,
        arrayTopParent,
        arrayBottomParent,
      }
      );

    // ✴️ THE END of content flow:
    // if there is no next element, then we are in a case where the 'html2pdf4doc-content-flow-end' element is current.
    if (!nextElement) {
      this._node.markProcessed(currentElement, 'content-flow-end');
      this._debug._parseNode && console.log('%c END _parseNode (!nextElement)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd()
      return
    }

    const currentElementBottom = this._node.getBottom(currentElement, this._root);

    // ✴️ BOTTOM SIGNPOST of a split table part that does not fit on the page.
    if (
      this._node.isBottomSignpost(currentElement)
      && currentElementBottom > this.pages.at(-1).pageBottom
      && this._fitTablePartAboveBottomSignpost(currentElement, currentElementBottom)
    ) {
      this._node.markProcessed(currentElement, 'bottom signpost: the table part above it was reduced');
      this._debug._parseNode && console.log('%c END _parseNode (bottom signpost)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd();
      return
    }

    const arrayParentBottomEdge = arrayBottomParent ? this._node.getBottom(arrayBottomParent, this._root) : undefined;

    // * We want to keep the passed 'arrayParentBottomEdge' value so that we can pass it
    // * on to the next step in the loop if necessary, even if we have to change
    // * this in the current step to handle edge cases.
    // * nullish coalescing keeps legitimate 0 offsets, yet still falls back
    // * to the element itself when the parent is missing or stale.
    let currentParentBottomEdge = arrayParentBottomEdge;

    // * If there is a arrayParentBottomEdge - we are dealing with the last child of the last child
    // * (have after the current element the lower edges of one or more of its parents).
    // * Consider the case of extreme design:
    // * if the custom design shifts arrayParentBottomEdge down a lot because of padding or margins or similar.
    // * Then let's check where the bottom edge of the current element is.
    // * If currentElementBottom is lower than “start of new page” (currentElementBottom > this.pages.at(-1).pageBottom) -
    // * this case is handled further, with an attempt to split the current element.
    // * But if it is higher (currentElementBottom <= this.pages.at(-1).pageBottom) - we won't try to split it lower in the algorithm.
    // * And the space is occupied by something between the current element and the lower bounds of its parents.
    // * And this “something” we don't know - we only know the lower bounds of some nested elements.
    // ** Let's try to insert a page break between the bottom borders of the parents.
    // ** Also check - if the distance between the bottom border of the current and its parent is
    // ** 1) greater than 1 page,
    // ** 2) has no break point (something solid)
    // ** - we'll describe it as an unsolved issue for now.

    const currentElementTop = this._node.getTop(currentElement, this._root);

    // Tail exists only if the space between the current element’s bottom and its parent’s bottom
    // exceeds a full page (i.e., the tail of wrappers below the current element is longer than a page).
    // Using `top` here misclassifies long elements as a tail; rely on `currentElementBottom` instead.
    const _isTailLongerThanPage = arrayParentBottomEdge !== undefined && ((arrayParentBottomEdge - currentElementBottom) >= this._referenceHeight);
    if (_isTailLongerThanPage) {
      // ** if arrayParentBottomEdge ---> current is LAST
      // ** if arrayParentBottomEdge > (currentElementTop + this._referenceHeight) ---> we have a “tail” of the lower bounds of the parent tags,
      // * and there are obviously set margins or paddings that take up space.
      // * And now the only case where we can insert a page break between these boundaries
      // * (register a break after an element without having the next one).
      // * To do this, we will have to insert a service element after the desired parent element
      // * and assign the service element as the “start of the page”.

      currentParentBottomEdge = undefined;

      this._debug._parseNode && console.log(
        '🪁 Tail: We got a tail from the lower shells of the last child. Giving up our “last child” rule here and will try to insert a page break at the end of some parent. ',
        {arrayParentBottomEdge, currentParentBottomEdge,  currentElementBottom, pageBottom: this.pages.at(-1).pageBottom,},
        {currentElement, arrayBottomParent},
      );

      if (currentElementBottom <= this.pages.at(-1).pageBottom) {
        this._debug._parseNode && console.log('🪁 Tail: currentElementBottom <= this.pages.at(-1).pageBottom', );



        // * try to insert a page break between the bottom borders of the parents.

        const _parents = [];
        let _el = currentElement;

        this._debug._parseNode && console.log('🪁 Tail: currentElement', currentElement);

        while (_el && _el !== arrayBottomParent) {
          _parents.push({
            element: _el,
            bottom: this._node.getBottom(_el, this._root)
          });
          _el = _el.parentElement;
        }

        if (_el === arrayBottomParent) {
          _parents.push({
            element: arrayBottomParent,
            bottom: arrayParentBottomEdge,
          });
        } else {
          throw new Error('"bottom" parent not found in the ancestor chain');
        }

        this._debug._parseNode && console.log('🪁 Tail: _parents', _parents);

        // We start checking the current page. But if this “tail” is longer than the page,
        // we may need to break it more than once.

        this._debug._parseNode && console.log('🪁 Tail: current PageBottom', this.pages.at(-1).pageBottom);

        for (let i = 0; i < _parents.length; i++) {
            this._debug._parseNode && console.log('🪁 Tail: _parents[i].bottom', _parents[i].bottom, _parents[i].element);

          // We go down, that is, we assume that the previous element has been validated and fits in the page.
          // The very first one is the current one, and it fits.
          // If the i-th parent doesn't fit - we insert a page break after its last child (as its last child).
          if (_parents[i].bottom > this.pages.at(-1).pageBottom) {
            this._debug._parseNode && console.log('🪁 Tail: _parents[i].bottom > this.pages.at(-1).pageBottom', _parents[i].bottom, '>', this.pages.at(-1).pageBottom, _parents[i].element);

            const _newPageStarter = this._node.createNeutral();
            _newPageStarter.classList.add('service');
            this._DOM.insertAtEnd(_parents[i].element, _newPageStarter);
            this._registerPageStart({
              element: _newPageStarter,
              context: '_isTailLongerThanPage'
            }); // do not do PageStart improvement
            this._debug._parseNode && console.log('_registerPageStart', _newPageStarter);
            this._node.markProcessed(_newPageStarter, 'node is ForcedPageBreak');

            // * pageBottom has just been updated!

            // check if here is more then 1 split
            // this._node.getTopForPageStartCandidate(pageStart, this._root) + this._referenceHeight

            this._debug._parseNode && console.log(this.pages.at(-1).pageBottom, arrayParentBottomEdge);

            if (arrayParentBottomEdge > this.pages.at(-1).pageBottom) {
              this._debug._ && console.log('🧧 • arrayParentBottomEdge > this.pages.at(-1).pageBottom');
              // and go to next index
            } else {
              // stop iterating
              this._debug._parseNode && console.log('%c END _parseNode (bottom Tail of parents)', CONSOLE_CSS_END_LABEL);
              this._debug._parseNode && console.groupEnd();
              return
            }

          }
        }

        this._debug._parseNode && console.log('%c END _parseNode (bottom Tail of parents)', CONSOLE_CSS_END_LABEL);
        this._debug._parseNode && console.groupEnd();
        return

      } else {
        // At this point the parent chain forms a tail, but the current element itself still
        // stretches below the page cut. We cannot resolve the tail until the element fits, so
        // control falls through to the generic overflow logic below.
        this._debug._parseNode && console.log('🪁 Tail: currentElementBottom > this.pages.at(-1).pageBottom', 'DOING NOTHING' );
      }
    }

    // * Case after the next element has been registered
    // * and we are looking at it again
    // * (e.g. it is the height of the entire next page and falls under inspection).

    //! currentParentBottomEdge is refreshed right before, so descendants see live parent boundaries.
    const currentBlockBottom = currentParentBottomEdge ?? currentElementBottom;
    // * The last child of its parents has their bottom edges below it, such
    // * as the bottom padding of a wrapper: they end on the page where the
    // * element ends. An element that is split or placed whole keeps room
    // * for them: a table or a grid under its last part, as for its own
    // * bottom frame (see getSplitChildren), and a block placed whole below
    // * itself (see _placeWholeBlock).
    const tailBelow = currentParentBottomEdge === undefined
      ? 0
      : Math.max(0, currentParentBottomEdge - currentElementBottom);

    this._debug._parseNode && console.log('[_parseNode]', {currentBlockBottom, currentParentBottomEdge, currentElementBottom});
    // * A page may start with an element that is taller than the page, such as
    // * a formula after another tall block. It is not done yet: an atomic
    // * element (see getAtomicType) is still reduced to fit its page. What
    // * cannot be split and has no such type stays as it is.
    if (
      // * already registered:
      this.pages.at(-1).pageStart === currentElement
      &&
      // * fits in the next page, or there is nothing to do with it:
      (
        currentBlockBottom <= this.pages.at(-1).pageBottom
        || (this._node.isNotBreakable(currentElement) && !this._node.getAtomicType(currentElement))
      )
    ) {
      this._node.markProcessed(currentElement, 'node is already registered and fits in the page');
      this._debug._parseNode && console.log('%c END _parseNode (node is already registered and fits in the next page)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd();
      return
    }

    // * Edge case, where we jumped through the check of the Previous or Parent (for example, in the tail case,
    // * going upward in search of a better page start), and the Current is already below the page limit.
    // * We need to check to make sure the Current one isn't compromised - or we should go back an element.
    // ** The >= condition works for any elements except ones that have no height (and should not produce new pages).
    // ** So let's add a height condition: (currentElementBottom - currentElementTop)

    if ((currentElementTop >= this.pages.at(-1).pageBottom) && (currentElementBottom - currentElementTop)) {
      const canUseParentTop = isFirstChild && Boolean(arrayTopParent);
      const parentTop = canUseParentTop ? this._node.getTopForPageStartCandidate(arrayTopParent, this._root) : undefined;
      const beginningTail = Boolean(parentTop) && (currentElementTop - parentTop >= this._referenceHeight);

      if (beginningTail) {
        // The top parent wrapper already spans more than a page above the current element.
        // Keep the element as the page-start anchor without climbing to the arrayTopParent: the
        // tail will be handled by downstream logic once the element fits on the new page.
        this._debug._parseNode && console.log(
          '🪁 beginning Tail',
          {parentTop, currentParentBottomEdge, currentElementTop, pageBottom: this.pages.at(-1).pageBottom,},
          {currentElement, arrayTopParent},
        );
      } else {
        // * No beginningTail:
        // most often the element is simply overflowed or wrapped in a thin
        // inline/contents container. Try to register the element (with semantic improvement)
        // so that findBetterPageStart can climb to a stable wrapper if needed.

        // * Thin wrappers (e.g. inline or contents containers)
        // contribute almost no intrinsic height: their children carry the layout box.
        // Once such a wrapper crosses the page boundary, repeating the tail logic on it
        // only triggers the “improve page start” flow again and produces duplicate breaks
        // (StrictDoc "Image in autogen >.document@ case).
        // Block wrappers, on the other hand, still need the tail loop.
        // To differentiate, look at the computed display; inline/contents are treated
        // as thin wrappers, block-level displays continue with the original flow.
        const currentDisplay = this._DOM.getComputedStyle(currentElement)?.display || '';
        const isInlineWrapper = currentDisplay.includes('inline');
        const isContentsWrapper = currentDisplay === 'contents';
        if (isInlineWrapper || isContentsWrapper) {
          this._debug._parseNode && console.log('🧅 current in thin wrapper');
          this._registerPageStart({
            element: currentElement,
            improveResult: true,
            context: '🧅 current in thin wrapper'
          });
          this._debug._parseNode && console.log('%c END _parseNode (registered new page start)', CONSOLE_CSS_END_LABEL);
          this._debug._parseNode && console.groupEnd();
          return
        }
      }

      this._registerPageStart({
        element: currentElement,
        improveResult: !beginningTail,
        context: 'currentElementTop >= this.pages.at(-1).pageBottom'
      });
    }

    // FORCED BREAK
    if (this._node.isForcedPageBreak(currentElement)) {
      // TODO I've replaced the 'next' with the 'current' - need to test it out
      this._registerPageStart({ element: currentElement, context: 'currentElement is ForcedPageBreak' });
      this._node.markProcessed(currentElement, 'node is ForcedPageBreak');
      this._debug._parseNode && console.log('%c END _parseNode (isForcedPageBreak)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd();
      return
    }

    this.strictAssert( // is filtered in the function _gerChildren()
      this._DOM.getElementOffsetParent(currentElement),
      'it is expected that the element has an offset parent',
      currentElement);

    const nextElementTop = this._node.getTop(nextElement, this._root);
    this._debug._parseNode && console.log(...consoleMark,
      '• pageBottom', this.pages.at(-1).pageBottom,
      '\n',
      '• nextElementTop',nextElementTop,
      );

    // TODO if next elem is SVG it has no offset Top!

    if (nextElementTop <= this.pages.at(-1).pageBottom) {
      this._debug._parseNode && console.log(
        'nextElementTop <= this.pages.at(-1).pageBottom', nextElementTop, '<=', this.pages.at(-1).pageBottom
      )
      // * IF: nextElementTop <= this.pages.at(-1).pageBottom,
      // * then currentElement fits.

      this._node.markProcessed(currentElement, 'node fits');

      // ** Check for page break markers inside.
      // ** If there are - register new page starts.
      // * A break inside a row of a table or a grid is not followed
      // * (see isInsideTableOrGridRow).
      this._node.findAllForcedPageBreakInside(currentElement)
        .filter(element => !this._isPageBreakInRow(element, element))
        .forEach(
          element => {
            this._node.markProcessed(element, 'node is ForcedPageBreak (inside a node that fits)');
            this._registerPageStart({ element, context: 'All Forced Page Break Inside currentElement' });
          }
        );
      // TODO: это может быть внутри таблицы или другого элемента,
      // который мы не хотим / не можем разбить обычным образом!
      // Нужно проверять currentElement
      // * Rows of tables and grids are checked above (isInsideTableOrGridRow).
      // * Other elements that are not cut in the usual way are still to check.

      // * ... then continue.

      this._debug._parseNode && console.log('%c END _parseNode (node pass)', CONSOLE_CSS_END_LABEL);
      this._debug._parseNode && console.groupEnd();
      return

    } else {
      this._debug._parseNode && console.log(
        'nextElementTop > this.pages.at(-1).pageBottom', nextElementTop, '>', this.pages.at(-1).pageBottom
      )
      // * ELSE IF: nextElementTop > this.pages.at(-1).pageBottom,
      // * nextElement does not start on the current page.
      // * Possible cases for the currentElement:
      // *** (1) is fit in one piece on the current page
      // *** (0) in one piece should be moved to the next page
      // *** (2) must be split

      // IF currentElement does fit
      // in the remaining space on the page,
      if (currentBlockBottom <= this.pages.at(-1).pageBottom) {
        this._debug._parseNode && console.log(
          'currentBlockBottom <= this.pages.at(-1).pageBottom', currentBlockBottom, '<=', this.pages.at(-1).pageBottom,
          '\n register nextElement as pageStart'
        );
        // we need <= because split elements often get equal height // todo comment

        // ? The currentElement has a chance to be the last one on the page.
        const noHangingElement = this._node.isNoHanging(currentElement)
          ? currentElement
          : this._node.findNoHangingTail(currentElement);
        if (noHangingElement) {
          this._debug._parseNode && console.log(
            'currentElement fits / last, and _isNoHanging => move it to the next page'
          )
          // ** if currentElement can't be the last element on the page,
          // ** immediately move it to the next page:
          this._node.markProcessed(currentElement, 'it fits & last & _isNoHanging => move it to the next page');
          this._registerPageStart({
            element: noHangingElement,
            improveResult: true,
            context: 'currentElement is NoHanging'
          });

          this._debug._parseNode && console.log('%c END _parseNode (isNoHanging)', CONSOLE_CSS_END_LABEL);
          this._debug._parseNode && console.groupEnd();
          return
        }

        // * AND it's being fulfilled:
        // *** nextElementTop > this.pages.at(-1).pageBottom
        // * so this element cannot be the first child,
        // * because the previous element surely ends before this one begins,
        // * and so is its previous neighbor, not its parent.
        this._registerPageStart({
          element: nextElement,
          type: 'next',
          context: 'currentBlockBottom <= PgBtt && nextElementTop > PgBtt'
        });
        this._node.markProcessed(currentElement, `fits, its bottom falls exactly on the cut`);
        this._node.markProcessed(nextElement, `starts new page, its top is exactly on the cut`);
        this._debug._parseNode && console.log('%c END _parseNode (currentElement fits, register the next element)', CONSOLE_CSS_END_LABEL);
        this._debug._parseNode && console.groupEnd();
        return
      }

      // * Check the possibility of (0)

      // TODO перемещаем ниже отсюда кейс "Проверка на isNoHanging(currentElement)"" - это нужно тестировать!

      // * Check the possibility of (1) or (0): on current or next page in one piece?

      // * A wrapper of an image, or a figure with its caption, is placed as
      // * one element, and only its image is reduced. A padding or border of
      // * such a wrapper that is too tall for a page would leave the image no
      // * room, so it is cut off first, as for any block: the content keeps
      // * its size. A block that the user keeps whole is not looked into.
      if (nextElementTop >= currentElementBottom
        && currentElementBottom - currentElementTop > this._referenceHeight
        && this._node.getAtomicType(currentElement) === 'media'
        && !this._node.isMarkedMedia(currentElement) && !this._node.isNoBreak(currentElement)) {
        const edge = await this._cutOversizedEdge({
          isFirstChild, isLastChild, previousElement, currentElement, nextElement,
          arrayTopParent, arrayBottomParent, tailBelow,
          // * The image must stay: both edges are cut off it.
          keepsWhole: false,
        });
        if (edge.isDone) {
          this._debug._parseNode && console.groupEnd();
          return;
        }
      }

      // IMAGE with optional resizing
      // TODO float images

      // * Only an element of the media type is placed as an image: a formula
      // * is text, even when it is drawn with an SVG (see isFormula), and
      // * a block with a set height around an image is placed as a whole
      // * (see getAtomicType).
      const resolvedMedia = this._node.getAtomicType(currentElement) === 'media'
        ? this._node.resolveReplacedElement(currentElement, { prefer: 'first' })
        : null;
      // * An SVG that was not wrapped (inside a line of text) cannot be measured:
      // * it is not placed as media here.
      const mediaElement = resolvedMedia && this._node.getMediaBox(resolvedMedia) ? resolvedMedia : null;

      if (mediaElement) {
        // * CASE: a node is (or wraps) a single replaced element (IMG/SVG/OBJECT/…).
        // *** Trigger: currentElement cannot be split further, resolveReplacedElement unwraps it
        // *.  to one media box.
        // *** Goal: treat the media as an atomic block that we may keep, scale to remaining space,
        // *.  or move to next page.
        // *** Difference from the common branch: no child splitting; instead we measure
        // *   the actual bitmap/SVG box and compensate for inline baseline gap so the page cut
        // *   happens exactly at the visual bottom of the media.

        // TODO needs testing

        // * An SVG element has no layout offsets: it is measured and reduced
        // * through its wrapper (see wrapStandaloneSvgs and getMediaBox).
        const isSvgMedia = this._node.isSVG(mediaElement);
        const currentImage = this._node.getMediaBox(mediaElement);

        const currentImageTop = this._node.getTop(currentImage, this._root);
        const currentImageBottom = this._node.getBottom(currentImage, this._root);
        const parentTopForImage = (isFirstChild && arrayTopParent)
          ? this._node.getTop(arrayTopParent, this._root)
          : undefined;

        // * The space below the image that must stay on the same page with it:
        // * the gap under an inline image in its line, and the padding and border
        // * of its wrapper (see getMediaGapBelow).
        const _imageParent = arrayTopParent || this._DOM.getParentNode(currentImage);
        const imgGapBelow = this._node.getMediaGapBelow({
          media: currentImage,
          element: currentElement,
          lineParent: _imageParent,
        });

        // include the wrapper's top margin only for the first child; otherwise
        // measure from the current image top.
        // if arrayParentBottomEdge: the node is last,
        // so the bottom edges of its parents also take away the space for the image.
        // They are below the image's own gap, so the larger of the two counts.
        let availableImageNodeSpace = this.pages.at(-1).pageBottom - currentImageTop - Math.max(
          imgGapBelow,
          arrayParentBottomEdge
            ? (arrayParentBottomEdge - currentImageBottom)
            : 0
        );


        // ? This variable is used in the “full page” case below, not here.
        // if parent: the node is first,
        // // so let's include the parent's top margins:
        // let fullPageImageNodeSpace = this._referenceHeight - imgGapBelow - (
        //    parentTopForImage !== undefined
        //     ? (currentImageTop - parentTopForImage)
        //     : 0
        // );
        // TODO: replace this._referenceWidth  with an padding/margin-dependent value


        const currentImageHeight = this._DOM.getElementOffsetHeight(currentImage);
        const currentImageWidth = this._DOM.getElementOffsetWidth(currentImage);

        this._debug._parseNode && console.log(
          '🖼️🖼️🖼️🖼️🖼️🖼️ (if mediaElement)', mediaElement,
          {
            _imageParent,
            arrayTopParent,
            arrayParentBottomEdge,
            availableImageNodeSpace,
            currentParentBottomEdge,
            currentElement,
            currentImage,
            currentImageHeight,
            currentImageWidth,
            isSvgMedia,
            imgGapBelow,
            parentTopForImage,
          }
        );

        // if it fits
        if (currentImageHeight < availableImageNodeSpace) {
          // * An image wider than the page is reduced to fit its width,
          // * and it fits by height all the more.
          if (currentImageWidth > this._referenceWidth) {
            this._fitMediaElement({
              currentImage,
              height: currentImageHeight,
              width: currentImageWidth,
              vspace: availableImageNodeSpace,
            });
          }
          // just leave it on the current page
          this._node.markProcessed(currentElement, 'IMG that fits, and next starts on next');
          this._registerPageStartAfterReduction({
            nextElement,
            context: 'currentImageHeight < availableImageNodeSpace'
          });
          this._debug._parseNode && console.log('Register next elements; 🖼️🖼️🖼️ IMG fits:', currentElement);
          this._debug._parseNode && console.log('%c END _parseNode 🖼️ IMG fits', CONSOLE_CSS_END_LABEL);
          this._debug._parseNode && console.groupEnd();
          return
        }

        // if not, try to fit it
        const ratio = availableImageNodeSpace / currentImageHeight;

        // * An image that must keep its size moves on with at most one element
        // * before it, unless it already has the largest room it can get here
        // * (see findNoScalePageStart).
        const pageStartElement = isSvgMedia ? currentImage : mediaElement;
        const noScaleStart = this._node.isNoScaleBlock(currentElement)
          ? this._node.findNoScalePageStart(pageStartElement, this.pages.at(-1)?.pageStart, this._root)
          : null;

        // * The images of the same figure above this one on this page are
        // * reduced with it, with one scale (see getFigureImagesAbove).
        const above = this._node.getFigureImagesAbove(currentElement, this._root, this.pages.at(-1).pageTop);
        const aboveHeight = above.reduce((sum, image) => sum + image.height, 0);
        const figureScale = (availableImageNodeSpace + aboveHeight) / (currentImageHeight + aboveHeight);

        // * Reduce the image to stay on this page, or move it on.
        // * Table and grid rows follow the same rule (see canReduceBlockIntoSpace).
        // * Whether it stays is decided by the image alone. The images of the
        // * figure above it only share the reduction.
        // * As for a block placed whole: a no-hanging image moves on when on
        // * the new page it is not the last element.
        const roomToKeepUnder = this._getRoomToKeepUnderNoHanging({
          element: currentElement,
          nextElement,
          height: this._DOM.getElementOffsetHeight(currentElement),
          width: currentImageWidth,
          room: this._referenceHeight,
        });
        if (roomToKeepUnder === null && this._node.canReduceBlockIntoSpace({
          space: availableImageNodeSpace,
          height: currentImageHeight,
          fullWindow: this._referenceHeight,
          width: currentImageWidth,
          fullWidth: this._referenceWidth,
          element: currentElement,
          isBestWindow: noScaleStart?.isBestWindow,
        })) {
          this._debug._parseNode && console.log('Register next elements; 🖼️🖼️🖼️ IMG RESIZE to availableImageNodeSpace:', availableImageNodeSpace, currentElement);
          this._node.markProcessed(currentElement, `IMG with ratio ${ratio}, and next starts on next`);
          // reduce it a bit
          this._reduceFigureImages(above, figureScale);
          this._fitMediaElement({
            currentImage,
            height: currentImageHeight,
            width: currentImageWidth,
            vspace: currentImageHeight * figureScale,
          });
          // and leave it on the current page
          this._registerPageStartAfterReduction({
            nextElement,
            context: 'current IMG was RESIZED to availableImageNodeSpace'
          });
          this._debug._parseNode && console.log('%c END _parseNode 🖼️ IMG scaled', CONSOLE_CSS_END_LABEL);
          this._debug._parseNode && console.groupEnd();
          return
        }

        // otherwise move it to next page,
        // *** 'true':
        // *** add the possibility of moving it with the wrap tag
        // *** if it's the first child
        this._node.markProcessed(currentElement, `IMG starts on next`);

        // * The element that will start the next page is found first, and
        // * the page is registered after the image is reduced, so that the page
        // * starts at the wrapper of the reduced image, not inside it
        // * (as in _placeWholeBlock).
        // ** The page anchor might sit above the image,
        // ** so the image must fit within the remaining page height.
        // * `nextPageBottom - currentImageTop` is not equal to this._referenceHeight
        // * because the page is likely to start somewhere above the image itself,
        // * at an element that must stay with it (see findBetterPageStart).
        const nextPageStart = noScaleStart
          ? noScaleStart.pageStart
          : this._node.findBetterPageStart(pageStartElement, this.pages.at(-1)?.pageStart, this._root);
        const nextPageBottom = this._node.getPageStartTopInfo(nextPageStart, this._root).top
          + this._referenceHeight;

        // * Rebuild the lower boundary for wrappers where the image stays the last child.
        // * arrayParentBottomEdge only exists when the current element is the last child in the loop.
        // * The wrappers' edges are below the image's own gap, so the larger of the two counts.
        const tailParent = arrayParentBottomEdge
          ? null
          : this._node.findLastChildParent(currentElement, this._contentFlow);
        const tailBottomEdge = arrayParentBottomEdge
          ? arrayParentBottomEdge
          : this._node.getBottom((tailParent || currentElement), this._root);
        const fullPageImageNodeSpace = nextPageBottom - currentImageTop - Math.max(
          imgGapBelow,
          tailBottomEdge - currentImageBottom,
          roomToKeepUnder?.(nextPageBottom - currentImageTop - currentImageHeight) || 0
        );

        // and avoid page overflow if the picture is too big to fit on the page as a whole
        let scaler = null;
        if (currentImageHeight > fullPageImageNodeSpace || currentImageWidth > this._referenceWidth) {
          scaler = this._fitMediaElement({
            currentImage,
            height: currentImageHeight,
            width: currentImageWidth,
            vspace: fullPageImageNodeSpace,
          });
          this._node.markProcessed(currentElement, `IMG starts on next and resized`);
          this._debug._parseNode && console.log('🖼️ ..and fit it to full page', currentElement);
        }
        this._registerPageStart({
          element: (scaler && nextPageStart === currentImage) ? scaler : nextPageStart,
          context: noScaleStart ? 'move no-scale IMG to next page' : 'move IMG it to next page',
        });
        this._debug._parseNode && console.log('🖼️ register Page Start', currentElement);
        this._debug._parseNode && console.log('%c END', CONSOLE_CSS_END_LABEL);
        this._debug._parseNode && console.groupEnd();
        return
      }

      // ... in case nextElementTop > this.pages.at(-1).pageBottom
      // * An atomic element that is not an image itself, such as an empty box
      // * with a set height or a block that the user does not allow to split,
      // * is placed whole by the rules of its type (see getAtomicType).
      // * Only in the usual flow, where the next element is below it:
      // * items side by side, such as grid items that are not split,
      // * move as they are.
      if (this._node.getAtomicType(currentElement) && nextElementTop >= currentElementBottom) {
        this._debug._parseNode && console.log(
          '🥁 currentElement is placed like an image', currentElement
        );
        this._placeWholeBlock({ currentElement, nextElement, currentElementTop, nextElementTop, tailBelow });
        return
      }

      // * Check the possibility of (1) or (2): split or not?

      this._debug._parseNode && console.log(
        'split or not? \n',
        'currentBlockBottom', currentBlockBottom
      );

      //// MOVE UP:
      //// IF currentElement does fit
      //// in the remaining space on the page,

      this._debug._parseNode && console.log(
        'currentParentBottomEdge || currentElementBottom',
        {currentParentBottomEdge, currentElementBottom},
        'currentBlockBottom > this.pages.at(-1).pageBottom', currentBlockBottom, '>', this.pages.at(-1).pageBottom
      );

      // TODO TEST ME: #fewLines
      if (this._DOM.getElementOffsetHeight(currentElement) < this._minimumBreakableHeight) {
        this._registerPageStart({
          element: currentElement,
          improveResult: true,
          context: 'starts new page, #fewLines; nextElementTop > this.pages.at(-1).pageBottom'
        });
        this._node.markProcessed(currentElement, `starts new page, #fewLines`);
        this._debug._parseNode && console.log('%c END _parseNode #fewLines', CONSOLE_CSS_END_LABEL);
        this._debug._parseNode && console.groupEnd();
        return
      }

      // * A padding or border that is too tall for a page is cut off the
      // * block (see _cutOversizedEdge).
      let hasNothingToSplit = false;
      if (nextElementTop >= currentElementBottom
        && currentElementBottom - currentElementTop > this._referenceHeight) {
        const edge = await this._cutOversizedEdge({
          isFirstChild, isLastChild, previousElement, currentElement, nextElement,
          arrayTopParent, arrayBottomParent, tailBelow,
        });
        if (edge.isDone) {
          this._debug._parseNode && console.groupEnd();
          return;
        }
        hasNothingToSplit = edge.hasNothingToSplit;
      }

      // * A block whose padding or border above its first child, or below
      // * its last child, does not fit in a page cannot be split by its
      // * children: the space stays in one piece and goes past the bottom
      // * of its page. This is not supported. The block is placed whole, as
      // * one that the library cannot split: it moves to the next page and
      // * is reduced with its content to fit there, whatever the content is,
      // * so that the pages after it stay right (see docs/UNSUPPORTED.md).
      // * The space above is compared with a whole page, not with the room
      // * under the elements that move with the block: those elements, such
      // * as a chain of headings, may take most of the page, and then an
      // * ordinary block with a small padding would be reduced to nothing.
      if (nextElementTop >= currentElementBottom
        && (hasNothingToSplit || this._node.hasEdgeTallerThan(currentElement, {
          top: this._referenceHeight,
          bottom: this._referenceHeight - tailBelow,
        }))) {
        const scale = this._placeWholeBlock({
          currentElement, nextElement, currentElementTop, nextElementTop, tailBelow, kind: 'unimplemented',
        });
        this._node._context?.layoutIssues.report({
          kind: LAYOUT_ISSUE.oversizedEdgeMitigated,
          message: 'A block whose padding or border is taller than a page was reduced as a whole, with its content, to fit a page.',
          element: currentElement,
          scale,
        });
        return;
      }

      // otherwise try to break it and loop the children:
      // * If nothing of the element stays on this page, it moves to the next
      // * page whole, and the elements that must stay with it, such as the
      // * title of the block it is in, move with it (see findBetterPageStart).
      // * Then it gets only the room under them on the next page, and it is
      // * measured for that room (firstFullPageHeight).
      const nextPageStart = this._node.findBetterPageStart(currentElement, this.pages.at(-1)?.pageStart, this._root);
      const roomUnderElementsBefore = this._referenceHeight
        - (currentElementTop - this._node.getTop(nextPageStart, this._root));

      const children = await this._node.getSplitChildren(
        currentElement,
        this.pages.at(-1).pageBottom,
        this._referenceHeight,
        this._root,
        { firstFullPageHeight: roomUnderElementsBefore, tailBelow, withPauses: true },
      );
      this._debug._parseNode && console.log(
        'try to break it and loop the children:', children
      );

      // **
      // * The children are processed.
      // * Depending on the number of children:

      const childrenNumber = children.length;

      // * Parse children:
      if (childrenNumber) {
        // * Process children if exist

        // * Pass from the top level or set current as parent if at the top level there was a reset
        const _arrayTopParent = arrayTopParent ? arrayTopParent : currentElement;
        const _arrayBottomParent = arrayBottomParent ? arrayBottomParent : currentElement;

        // * In a fully split node, or in a node that has received the 'slough' attribute,
        // * children replace it.
        // * So we don't take into account the last child bottom margins (arrayParentBottomEdge).
        const isSlicedParent = this._node.isSliced(currentElement) || this._node.isSlough(currentElement);

        this._debug._parseNode && console.log({isSlicedParent, arrayTopParent,})
        await this._parseNodes({
          array: children,
          previous: previousElement,
          next: nextElement,
          arrayTopParent: isSlicedParent ? undefined : _arrayTopParent,
          arrayBottomParent: isSlicedParent ? undefined : _arrayBottomParent,
        });
        this._node.markProcessed(currentElement, `getSplitChildren and _parseNodes`);
      } else {
        // * Splitting may change the element in place without cutting it.
        // * For example, a table or a grid whose first row starts with an image
        // * a little taller than the space left on the page: the image is reduced
        // * to fit (see getSplitPointsPerCells), and then the whole table fits
        // * and needs no cut. The measurements above were taken before that,
        // * so the element is parsed again instead of being moved to the next page
        // * whole, which would leave the space on this page empty.
        // * This happens only when the element became shorter, so it cannot repeat
        // * without end.
        if (this._node.getBottom(currentElement, this._root) < currentElementBottom) {
          this._debug._parseNode && console.log('%c END _parseNode (shorter after splitting, parse again)', CONSOLE_CSS_END_LABEL);
          this._debug._parseNode && console.groupEnd();
          await this._parseNode({
            isFirstChild,
            isLastChild,
            previousElement,
            currentElement,
            nextElement,
            arrayTopParent,
            arrayBottomParent,
          });
          return;
        }

        // * An element that cannot be split after all, such as a grid whose
        // * layout is not supported yet (see _keepGridWhole in grid.js), is
        // * placed as a block that cannot be split: it moves or is reduced
        // * to fit, as an image is.
        if (this._node.getAtomicType(currentElement) && nextElementTop >= currentElementBottom) {
          this._debug._parseNode && console.log('🥁 the element is not split; it is placed like an image', currentElement);
          this._placeWholeBlock({ currentElement, nextElement, currentElementTop, nextElementTop, tailBelow });
          this._debug._parseNode && console.log(`%c END _parseNode [•••]`, CONSOLE_CSS_END_LABEL, { currentElement });
          this._debug._parseNode && console.groupEnd();
          return;
        }

        // * An element that has nothing to split by and no type, such as
        // * a paragraph of fewer lines than can be split or a line of text,
        // * is moved to the next page below. When it is taller than the room
        // * it gets there, under the elements that move with it, it would go
        // * past the bottom of that page. Such an element is placed whole as
        // * one that the library cannot split yet: it moves on and is reduced
        // * to fit the room, and it is not reduced into the space left here,
        // * since it may hold text (see docs/OVERFLOW.md).
        // * The height is also measured exactly: the positions are rounded to
        // * whole pixels, and a fraction of a pixel can go past the page.
        const exactHeight = Math.max(currentElementBottom - currentElementTop, this._node.getUntransformedHeight(currentElement));
        if (nextElementTop >= currentElementBottom
          && exactHeight > roomUnderElementsBefore - tailBelow) {
          const scale = this._placeWholeBlock({
            currentElement, nextElement, currentElementTop, nextElementTop, tailBelow, kind: 'unimplemented',
          });
          scale && this._node._context?.layoutIssues.report({
            kind: LAYOUT_ISSUE.wholeElementReduced,
            message: 'An element that cannot be split is taller than a page, and was reduced as a whole to fit it.',
            element: currentElement,
            scale,
          });
          return;
        }

        // * If no children,
        // * move element to the next page.
        // ** But,

        this._debug._parseNode && console.log(
          ...consoleMark,
          '_registerPageStart (from _parseNode): \n',
          currentElement
        );
        this._registerPageStart({
          element: currentElement,
          improveResult: true,
          context: 'does not fit, has no children, register it (or parents if improved)'
        });
        this._node.markProcessed(currentElement, `doesn't fit, has no children, register it or parents`);
      }
    }

    this._debug._parseNode && console.log(`%c END _parseNode [•••]`, CONSOLE_CSS_END_LABEL, { currentElement });
    this._debug._parseNode && console.groupEnd();
  }

}
