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

const NARROWED_MESSAGE = 'An element wider than the printed page is adapted for print: its width is limited to the width of the page.';
const PRE_WRAPPED_MESSAGE = 'A preformatted text wider than the printed page is adapted for print: its long lines wrap, and its spaces are kept.';

const REDUCED_MESSAGE = 'A table, a grid or a flex container is wider than the printed page. It is reduced as a whole to fit the width of the page.';

const WIDE_MESSAGE = 'An element goes past the edge of the printed page. In print, what goes past the edge is cut, and the browser may print all pages smaller to hold it.';

/**
 * Makes the content that goes past the right edge of the printed area fit
 * it, where the document allows it, and tells the user about the content
 * that stays wider than the page.
 *
 * The steps go from the mildest to the strongest, and each one is taken
 * only for the elements still wide after the one before:
 * 1. Find the wide elements (findWideContent), and the media wider than
 *    the page anywhere in the content (see _findWideMedia).
 * 2. Then:
 *    - each media element wider than the page is made no wider than its
 *      parent, with its proportions (see _fitWideMedia);
 *    - each PRE in a wide element, or a wide PRE, wraps its long lines and
 *      keeps its spaces (see _wrapPreformatted);
 *    - in each wide element, the long words may break anywhere: a URL, a hash or an identifier
 *      of at least `longTokenLength` characters is wrapped in its own
 *      element, and the rest of the text keeps its rules (see
 *      wrapLongTokenTextNodes).
 *    Both changes are written together, and then the wide elements are
 *    measured again.
 * 3. A block, a table, a grid or a flex container that is still wide
 *    because of its own width, such as `width: 900px`, `width: 160%`,
 *    `min-width` or `width: max-content`, is made no wider than the room
 *    from its left edge to the right edge of the printed area, and its
 *    content wraps in it (see _narrowWideBlocks). Then the wide elements
 *    are measured again. Each element that fits now, and each PRE of step
 *    2, gives the user a note (wideContentAdapted).
 * 4. A table, a grid or a flex container that is still wide is reduced as
 *    a whole with CSS zoom, to the room from its left edge to the right
 *    edge of the printed area (see _zoomWideStructures). The user gets a
 *    note (wideContentReduced). Then the wide elements are measured again.
 * 5. Report each element that is still wide (contentWiderThanPage), such
 *    as a block of text that must not wrap, or a block whose padding alone
 *    is wider than the page.
 * Each step reads first and writes after, so the browser lays out the
 * document once for each step, not once for each element.
 *
 * Runs before the pages are calculated.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @param {Object} context
 * @param {number} context.width - the width of the printed area
 * @returns {Element[]} the elements that stay wider than the page
 */
export function fitWideContent(root, { width }) {
  // * Read: the wide elements, the wide media and the long words. Then
  // * write the media and the words together.
  let wide = this.findWideContent(root, { width });
  const media = _findWideMedia.call(this, root, width);
  if (!wide.length && !media.length) {
    return wide;
  }

  const minTokenLength = Number(this._config.longTokenLength) || 24;
  const textNodes = wide.flatMap(element => this.findLongTokenTextNodes(element, { minTokenLength }));
  const preformatted = _findWidePreformatted.call(this, wide);
  if (media.length || textNodes.length || preformatted.length) {
    _fitWideMedia.call(this, media);
    const wrapped = this.wrapLongTokenTextNodes(textNodes, { minTokenLength });
    _wrapPreformatted.call(this, preformatted);
    preformatted.forEach(element => _reportAdapted.call(this, element, PRE_WRAPPED_MESSAGE));
    _isDebug(this) && console.log('fitted media, wrapped long words and preformatted text of content wider than the page', media, wrapped, preformatted);
    // * The media that stand on their own are not in the wide elements: only
    // * the wide elements are measured again.
    wide = wide.length ? this.findWideContent(root, { width, scopes: wide }) : wide;
  }

  const narrowed = _narrowWideBlocks.call(this, wide, root, width);
  if (narrowed.length) {
    _isDebug(this) && console.log('blocks wider than the page narrowed', narrowed);
    wide = this.findWideContent(root, { width, scopes: wide });
  }

  const zoomed = _zoomWideStructures.call(this, wide, root, width);
  // * A narrowed element that fits now is told about as adapted; one that
  // * stays wide and is reduced with zoom is told about as reduced.
  narrowed
    .filter(element => !zoomed.some(item => item.element === element))
    .forEach(element => _reportAdapted.call(this, element, NARROWED_MESSAGE));
  if (zoomed.length) {
    zoomed.forEach(({ element, zoom }) => {
      // * The library changes the look of the document: the user is told
      // * (see LayoutIssues.report).
      this._context?.layoutIssues.report({
        kind: LAYOUT_ISSUE.wideContentReduced,
        message: REDUCED_MESSAGE,
        element,
        scale: zoom,
        record: { values: { zoom } },
      });
    });
    wide = this.findWideContent(root, { width, scopes: wide });
  }

  const limit = this._DOM.getElementBCR(root).left + width + 1;
  wide.forEach(element => {
    const box = this._DOM.getElementBCR(element);
    const overflow = Math.ceil(Math.max(box.right, _getContentRight.call(this, element, box)) - limit + 1);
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

/**
 * Finds the content that goes past the right edge of the printed area.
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
 * is not taken: the layout reduces it to the width of the page (see
 * _fitWideAtomicElements in pages.js). One that is only moved past the edge,
 * such as a block shifted by a transform, stays there, and is taken.
 * The content of a shadow root is drawn as the content of its host, and it
 * is found as the host: it cannot be changed from the document, but it is
 * cut in print all the same.
 *
 * All positions are read in one pass, with nothing written between them,
 * so the browser lays out the document once for all of them. The styles
 * are read only for the few elements found.
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @param {Object} context
 * @param {number} context.width - the width of the printed area
 * @param {Element[]} [context.scopes] - look only in these elements and
 *   their children, such as the wide elements found before a change;
 *   the whole content flow when not given
 * @returns {Element[]} the elements wider than the page
 */
export function findWideContent(root, { width, scopes = null }) {
  const rootLeft = this._DOM.getElementBCR(root).left;
  // * One pixel is a rounding of the layout, as in _fitWideAtomicElements.
  const limit = rootLeft + width + 1;
  // * An element that starts before the left edge, such as one with a
  // * negative margin, is cut there in print the same way.
  const leftLimit = rootLeft - 1;
  const elements = scopes
    ? scopes.flatMap(scope => [scope, ...this._DOM.getAll('*', scope)])
    : [...this._DOM.getAll('*', root)];

  const boxWide = [];
  const contentWide = new Set();
  // * The elements come in the order of the document, so a parent comes
  // * before its children.
  elements.forEach(element => {
    const box = this._DOM.getElementBCR(element);
    if (box.right > limit || (box.width > 0 && box.left < leftLimit)) {
      boxWide.push(element);
      contentWide.add(element);
      return;
    }
    if (_getContentRight.call(this, element, box) > limit) {
      contentWide.add(element);
    }
  });

  // * A grid or a flex container is as wide as its parent, and its columns
  // * or items may go past its own box: then its items are wide, and the
  // * container itself is the wide element.
  // * An inline element, such as a link or a code with a long word, is wide
  // * by its text: the block it stands in is the wide element.
  const lifted = [...new Set(boxWide.map(element => {
    let current = element;
    while (current !== root && this._DOM.getParentNode(current) !== root
      && this._DOM.getComputedStyle(current).display === 'inline') {
      current = this._DOM.getParentNode(current);
    }
    const parent = this._DOM.getParentNode(current);
    if (parent === root) return current;
    const display = this._DOM.getComputedStyle(parent).display;
    return display === 'grid' || display === 'flex' ? parent : current;
  }))];
  const outermostBoxes = lifted.filter(element => !lifted.some(outer => outer !== element && outer.contains(element)));
  const textSources = [...contentWide].filter(element => (
    !boxWide.includes(element)
    && !boxWide.some(wide => element.contains(wide))
    && ![...this._DOM.getChildren(element)].some(child => contentWide.has(child))
  ));

  return [...outermostBoxes, ...textSources]
    .filter(element => !_isLeftOutOnPurpose.call(this, element, root))
    .filter(element => !(this.getAtomicType(element) && _isOnlyTooWide.call(this, element, root, width)));
}

// * The media elements of the content that are wider than the page: an
// * image, a video, a canvas, an iframe, an image input, an SVG that scales
// * its drawing (with a viewBox). Such an element is reduced to the width of
// * the page in any case, and here it is reduced before the layout, with its
// * place in the layout. Reduced after the layout with a transform (see
// * _fitWideAtomicElements in pages.js), it is drawn small but keeps its
// * width in the layout: a column of a table that holds it stays as wide,
// * and when the layout of the content is wider than the printed area,
// * Chrome prints every page of the document smaller.
// * A smaller element, such as an icon in a table that is wide for another
// * reason, is not changed: in a table, the column of an element that may
// * shrink could become much narrower than it. An SVG without a viewBox does
// * not scale its drawing to a new size, it would be cut: it is left as it
// * is. What a parent clips, or what is out of the flow, is not changed
// * either (see _isLeftOutOnPurpose).
function _findWideMedia(root, width) {
  return [...this._DOM.getAll('img, svg, video, canvas, iframe, object, embed, input', root)]
    .filter(element => this.isReplacedElement(element))
    .filter(element => this._DOM.getElementTagName(element).toUpperCase() !== 'SVG' || element.hasAttribute('viewBox'))
    .filter(element => this._DOM.getElementBCR(element).width > width + 1)
    .filter(element => !_isLeftOutOnPurpose.call(this, element, root));
}

// * The element may be no wider than its parent, and keeps its proportions:
// * the same as `max-width: 100%; height: auto` in the styles of a page,
// * with the proportions of its box set by aspect-ratio, which an iframe or
// * an object would not keep by itself (its height would become the default
// * one). box-sizing: border-box keeps the borders of the element, such as
// * the default border of an iframe, inside that width. The size is set in
// * the style attribute of the element, which wins over the styles of the
// * document. A percentage of the width lets the
// * column of a table that holds the element become narrower than it.
// * The boxes are read first, then all elements are written.
function _fitWideMedia(media) {
  const boxes = media.map(element => this._DOM.getElementBCR(element));
  media.forEach((element, index) => this._DOM.setStyles(element, {
    'max-width': '100%',
    'box-sizing': 'border-box',
    'height': 'auto',
    'aspect-ratio': `${boxes[index].width} / ${boxes[index].height}`,
  }));
}

// * Reduces each wide table, grid or flex container as a whole with CSS
// * zoom, to the room from its left edge to the right edge of the printed
// * area, and returns the elements reduced with their zoom.
// *
// * Unlike a transform, zoom reduces the element in the layout too: the
// * layout of the content stays inside the printed area, and the parts made
// * when a table or a grid is split are copies of it with the same zoom.
// * The splitters of tables and grids measure with getBoundingClientRect,
// * which gives the sizes after the zoom (see getTop). A PRE is not reduced
// * so: its splitter measures with offsetHeight, which gives the size before
// * a zoom, and its parts would go past the bottom of their pages. Its lines
// * wrap instead (see _wrapPreformatted).
// * The width is the width on the screen, with the content that goes past
// * the box (see _getContentRight). The zoom of the element, if the document
// * gives it one, is kept: the new one is multiplied by it. Borders of 1px
// * do not get thinner with zoom, so the first zoom leaves the element a few
// * pixels too wide: the element is measured once more and reduced by the
// * rest. Each round reads all elements first, then writes all.
function _zoomWideStructures(wide, root, width) {
  const right = this._DOM.getElementBCR(root).left + width;
  const candidates = wide.filter(element => {
    if (this.getAtomicType(element) && !_isWrapperOfMedia.call(this, element)) return false;
    const style = this._DOM.getComputedStyle(element);
    return this.isTableNode(element, style) || this.isTableLikeNode(element, style)
      || this.isGrid(element, style) || style.display === 'flex';
  });
  const zooms = new Map();
  for (let round = 0; round < 2; round++) {
    const plan = candidates.map(element => {
      const box = this._DOM.getElementBCR(element);
      const drawn = Math.max(box.right, _getContentRight.call(this, element, box)) - box.left;
      const room = right - box.left;
      if (!(drawn > room + 0.5) || !(room > 0)) return null;
      const zoom = (parseFloat(this._DOM.getComputedStyle(element).zoom) || 1) * room / drawn;
      return { element, zoom };
    }).filter(Boolean);
    if (!plan.length) break;
    plan.forEach(({ element, zoom }) => {
      this._DOM.setStyles(element, { zoom: String(zoom) });
      zooms.set(element, zoom);
    });
  }
  _isDebug(this) && zooms.size && console.log('tables, grids and flex containers reduced to the width of the page', zooms);
  return [...zooms].map(([element, zoom]) => ({ element, zoom }));
}

// * The display of an element whose width the layout may limit: a block,
// * and also a table, a grid or a flex container, whose set width, such as
// * `width: 160%` or `min-width`, keeps it wide. A table cannot become
// * narrower than its content, and a grid keeps its tracks of set widths:
// * such an element stays wide and is reduced with zoom in the next step.
const NARROWED_DISPLAYS = new Set(['block', 'flow-root', 'list-item', 'table', 'grid', 'flex']);

// * Makes each wide block no wider than the room from its left edge to the
// * right edge of the printed area, and returns the blocks changed.
// *
// * max-width wins over width, also over `width: 900px` or `max-content`,
// * so the block becomes as wide as the room, and its text wraps in it.
// * min-width wins over max-width, so it is set to 0, or a minimum width
// * would keep the block wide. The room is counted from the left edge of the
// * block, not of the page: a block inside a parent with a padding starts to
// * the right of the edge of the page.
// * max-width is the width of the content box, unless the block has
// * box-sizing: border-box, so its padding and borders are taken from the
// * room. A block whose padding and borders alone take the room cannot be
// * narrowed: it is left to the next steps.
// * Only a block whose own box goes past the edge is changed. A block whose
// * text alone goes past it, such as a line that must not wrap, is as wide
// * as its parent already.
// * All values are read first, then all are written.
function _narrowWideBlocks(wide, root, width) {
  const right = this._DOM.getElementBCR(root).left + width;
  const plan = wide.map(element => {
    if (this.getAtomicType(element) && !_isWrapperOfMedia.call(this, element)) return null;
    const box = this._DOM.getElementBCR(element);
    if (box.right <= right + 1) return null;
    const style = this._DOM.getComputedStyle(element);
    if (!NARROWED_DISPLAYS.has(style.display)) return null;
    const shell = style.boxSizing === 'border-box' ? 0 : [
      style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth,
    ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
    const maxWidth = Math.floor(right - box.left - shell);
    return maxWidth > 0 ? { element, maxWidth } : null;
  }).filter(Boolean);
  plan.forEach(({ element, maxWidth }) => this._DOM.setStyles(element, {
    'max-width': `${maxWidth}px`,
    'min-width': '0',
  }));
  return plan.map(({ element }) => element);
}

// * Tells the user that the library changed the look of a wide element so
// * that it fits the page (see LayoutIssues.report).
function _reportAdapted(element, message) {
  this._context?.layoutIssues.report({
    kind: LAYOUT_ISSUE.wideContentAdapted,
    message,
    element,
  });
}

// * The PRE elements in the wide elements, and the wide PRE elements. The
// * tag is read only, no position.
function _findWidePreformatted(wide) {
  return [...new Set(wide.flatMap(element => [
    ...(this._DOM.getElementTagName(element) === 'PRE' ? [element] : []),
    ...this._DOM.getAll('pre', element),
  ]))];
}

// * The long lines of a PRE wrap, and its spaces, its indents and its line
// * breaks are kept: white-space: pre-wrap. pre-line would join the spaces,
// * and the indents of code would be lost. A long word in it, such as a
// * long string of code, may break anywhere.
// * A PRE is not reduced with zoom: its splitter measures with offsetHeight,
// * which gives the size before a zoom (see _zoomWideStructures).
function _wrapPreformatted(elements) {
  elements.forEach(element => this._DOM.setStyles(element, {
    'white-space': 'pre-wrap',
    'overflow-wrap': 'anywhere',
  }));
}

// * Whether the atomic element is wider than the page and starts inside the
// * printed area: then the layout reduces it to fit (see
// * _fitWideAtomicElements in pages.js), and it is not a problem to report.
// * One that starts before the left edge, such as a block with a negative
// * margin, stays out of the page after the reduction.
// * A block or a table around a media element, such as a div with only an
// * image in it, is taken as media too (see getAtomicType), but the layout
// * reduces only the media in it, and the wrapper stays as wide: it is not
// * left to the layout (see _isWrapperOfMedia).
function _isOnlyTooWide(element, root, width) {
  const box = this._DOM.getElementBCR(element);
  return this.getDrawnWidth(element) > width + 1 && box.left >= this._DOM.getElementBCR(root).left - 1
    && !_isWrapperOfMedia.call(this, element);
}

/**
 * The width an element takes on the screen, with the content that goes past
 * its box: a shadow host as wide as the page whose shadow tree is wider, or
 * a block whose text goes past it. For an element whose content stays in its
 * box, it is the width of the box.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {number}
 */
export function getDrawnWidth(element) {
  const box = this._DOM.getElementBCR(element);
  return Math.max(box.right, _getContentRight.call(this, element, box)) - box.left;
}

// * Whether the element is taken as media only for the media in it: it is
// * not a media element itself, but a block or a table around one.
function _isWrapperOfMedia(element) {
  return this.getAtomicType(element) === 'media' && !this.isReplacedElement(element);
}

// * Where the content of the element ends on the screen, from the left edge
// * of its box and its scrollWidth.
// * scrollWidth is counted in the units of the element before a zoom or a
// * transform, and the box on the screen after them: inside a table reduced
// * with zoom, a cell is drawn smaller than its scrollWidth says. So
// * scrollWidth is scaled by the ratio of the width of the box on the screen
// * to offsetWidth, which is in the same units as scrollWidth; for an element
// * that is not reduced the ratio is 1.
// * scrollWidth is rounded to a whole pixel, and the limit of the callers has
// * a pixel for that. Without an overflow, scrollWidth is the width inside
// * the borders, and the content stays inside the box.
function _getContentRight(element, box) {
  const offsetWidth = this._DOM.getElementOffsetWidth(element);
  const scale = offsetWidth > 0 ? box.width / offsetWidth : 1;
  return box.left + element.scrollWidth * scale;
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
