// 🖼️ media helpers

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('media');

// * The outer elements of formulas made by the common libraries:
// * MathJax (mjx-container), KaTeX (.katex-display for a formula on its own
// * line, .katex inside it and in a line of text), and MathML (math).
const FORMULA_SELECTOR = 'mjx-container, .katex-display, .katex, math';

const REPLACED_TAGS = new Set([
  'IMG',
  'SVG',
  'OBJECT',
  'EMBED',
  'IFRAME',
  'VIDEO',
  'AUDIO',
  'CANVAS'
]);

function _pickChild(node, prefer = 'self') {
  if (prefer === 'last') {
    return this.getFlowLastChild?.(node) || this._DOM.getLastElementChild(node);
  }
  // treat 'first' and default as the same fallback
  return this.getFlowFirstChild?.(node) || this._DOM.getFirstElementChild(node);
}

/**
 * @this {Node}
 */
export function isReplacedElement(element) {
  if (!element) {
    return false;
  }

  const tag = this._DOM.getElementTagName(element);
  if (!tag) {
    return false;
  }

  if (tag === 'INPUT') {
    const type = (this._DOM.getAttribute(element, 'type') || '').toLowerCase();
    return type === 'image';
  }

  // * The tag name of an element in the SVG namespace, such as an inline
  // * <svg>, is in lower case.
  return REPLACED_TAGS.has(tag.toUpperCase());
}

/**
 * Attempts to unwrap thin wrappers around a replaced element (IMG, SVG, etc.).
 * Returns the underlying replaced element or null if the chain branches or ends
 * without reaching one.
 *
 * @this {Node}
 */
export function resolveReplacedElement(element, { prefer = 'self' } = {}) {
  if (!element) {
    return null;
  }

  const visited = new Set();
  let current = element;

  while (current && !visited.has(current)) {
    visited.add(current);

    // * A formula is text, even when it is drawn with an SVG (see isFormula).
    if (this.isFormula(current)) {
      return null;
    }

    if (this.isReplacedElement(current)) {
      return current;
    }

    // Try to rely on resolveFlowBoxElement if available to unwrap display:contents.
    const flowCandidate = this.resolveFlowBoxElement(current, { prefer });
    if (flowCandidate && flowCandidate !== current) {
      if (this.isReplacedElement(flowCandidate)) {
        return flowCandidate;
      }
      current = flowCandidate;
      continue;
    }

    const elementChildren = this.getFlowChildren(current);

    const flowChildren = elementChildren.filter(child => {
      const display = this._DOM.getComputedStyle(child)?.display;
      return display !== 'none';
    });

    if (flowChildren.length !== 1) {
      _isDebug(this) && console.info('🖼️ resolveReplacedElement: branching or empty wrapper', current, flowChildren);
      return null;
    }

    current = _pickChild.call(this, current, prefer) || flowChildren[0];
  }

  return null;
}

/**
 * Decides whether a block that cannot be split, such as an image, is reduced
 * to stay in the space left on the page, instead of moving to the next page.
 * This is the media policy described in docs/MEDIA_POLICY.md, in one place
 * for the main flow of the page and for table and grid rows.
 *
 * The block is reduced if one of these holds:
 * - it keeps more than minRatio of the height it would have otherwise.
 *   Otherwise means at the top of a new page: its own height, or the full
 *   window if it is taller than that, since there it is reduced to the window
 *   in any case. A block wider than a page is reduced there to the width of
 *   the page in any case too, and so is its height, so only the reduction
 *   beyond that counts. The block is then reduced by one scale, the smaller
 *   of the two: to fit the space and to fit the width (the caller applies it).
 *   This matters for a small block near the bottom of a page:
 *   a small reduction is better than moving it on and leaving a gap.
 *   Once the space is less than half of the window, it decides only for
 *   a block lower than about 5/8 of the window (0.5 / 0.8);
 * - the space is at least half of the full window (if the kind of block
 *   allows it). Moving the block on would leave that space empty, and
 *   a smaller block is better than a half-empty page;
 * - it keeps all the height it would have otherwise, whatever its kind:
 *   moving it on gives it no more room. This is the case of a block taller
 *   than a page at the top of a page, for example the first block of the
 *   document. A kind that keeps only more than its minRatio (1 for a sized
 *   block) would move such a block on, and leave its page empty.
 * The parameters depend on the kind of block (_blockReductionParams).
 *
 * A block that must keep its size (isNoScaleBlock) is reduced here only by
 * a few pixels (_noScaleTolerance). Otherwise it moves on, and the caller
 * fits it to the window it gets there, which is the largest it can have.
 * When the block is already in that window, for example at the top of
 * a page, the caller says so with isBestWindow, and the block is reduced
 * to fit here: moving it on would give it no more room.
 * In the main flow this is strict: a block that must keep its size gets
 * the largest size it can have, even when it is taller than a page and
 * leaves the current page almost empty. The user asked for its size, and
 * the empty space is the price of that.
 * In a table or grid row (isInRow) a block that must keep its size but is
 * taller than the full window (after it is fitted to the width of the page)
 * is reduced here when the space here is at least a share of the full
 * window (_reduceAnywayHereMinRoomShare): it keeps its size nowhere, and
 * the room of a row is bound by its part, the signposts and the other
 * cells anyway. A large image in a table that must not be reduced is not
 * what a table is for, so the layout does not leave a page of the table
 * almost empty for it. In the usual layout this reduction is small.
 *
 * @this {Node}
 * @param {Object} params
 * @param {number} params.space - the height the block would be reduced to
 * @param {number} params.height - the height of the block
 * @param {number} params.fullWindow - the height the block would get
 *   at the top of a new page
 * @param {number} [params.width] - the width of the block
 * @param {number} [params.fullWidth] - the width of a page
 * @param {string} [params.kind] - the type of the atomic element, 'media'
 *   by default (see getAtomicType and _blockReductionParams in node.js)
 * @param {Element} [params.element] - the block, to check whether it must
 *   keep its size
 * @param {boolean} [params.isBestWindow] - the space is the largest window
 *   the block can get
 * @param {number} [params.minRatio] - overrides the minRatio of the kind;
 *   0 allows any reduction
 * @param {boolean} [params.isInRow] - the block is in a table or grid row
 * @returns {boolean}
 */
export function canReduceBlockIntoSpace({ space, height, fullWindow, width, fullWidth, kind = 'media', minRatio, element, isBestWindow = false, isInRow = false }) {
  if (!(space > 0) || !(height > 0)) {
    return false;
  }
  const widthScale = (width > 0 && fullWidth > 0) ? Math.min(1, fullWidth / width) : 1;
  if (element && this.isNoScaleBlock(element)) {
    if (isBestWindow || space >= height - this._noScaleTolerance) {
      return true;
    }
    if (!isInRow) {
      return false;
    }
    const isReducedThereAnyway = fullWindow > 0 && height * widthScale > fullWindow;
    return isReducedThereAnyway && space >= fullWindow * this._reduceAnywayHereMinRoomShare;
  }
  const params = this._blockReductionParams[kind] || this._blockReductionParams.media;
  const ratioLimit = minRatio ?? params.minRatio;
  const heightOtherwise = Math.min(height * widthScale, fullWindow > 0 ? fullWindow : Infinity);
  const keepsEnough = space / heightOtherwise > ratioLimit;
  const getsHalfPage = params.halfPage && fullWindow > 0 && space >= fullWindow / 2;
  const getsAllItCould = space >= heightOtherwise;
  return keepsEnough || getsHalfPage || getsAllItCould;
}

// * Elements of a form. They cannot be split, and the library has no way
// * to cut them; they are usually small and printed whole.
const FORM_TAGS = new Set([
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'BUTTON',
  'PROGRESS',
  'METER',
]);

/**
 * The type of an atomic element: an element that is not split between
 * pages, but placed whole. The type tells why the element is not split,
 * and it decides how the element is placed (see _blockReductionParams in
 * node.js and canReduceBlockIntoSpace):
 * - 'sized': a block with a set height and content (see isSizedBlock).
 *   The author has given the block its own size, so it is placed whole,
 *   as the author made it, whatever it holds, even an image. It moves to
 *   the next page, and it is reduced only to fit a page;
 * - 'media': an image or a similar element, known by its tag (IMG, SVG,
 *   CANVAS and so on, alone in its wrappers), a block that the user lists
 *   as media (data-media-selectors), or a figure with its caption.
 *   It cannot be split by its nature;
 * - 'box': a block with a height and no content (see isEmptyBox). The
 *   height may be set or come from the padding, the border, a ::before
 *   element or a shadow tree. The layout would split it by its children,
 *   but it has none;
 * - 'protected': the user does not allow to split it
 *   (data-no-break-selectors). The layout does not look inside it, so for
 *   the code it is not text, whatever it holds;
 * - 'unimplemented': the layout knows what the element is, but has no way
 *   to split it yet: a formula, a short table inside a table cell that is
 *   kept whole (see unsupported.js), an element of a form, an inline-block,
 *   a shadow host.
 *   It is placed whole, and it is reduced only when it is taller than
 *   a page.
 * The types are checked in this order. An element of no type returns null:
 * it is split by its children, or, when it is a small piece that is not
 * split (the lines of a paragraph, a short paragraph, a part made by
 * cutting an element), it moves to the next page as it is.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {'sized' | 'media' | 'box' | 'protected' | 'unimplemented' | null}
 */
export function getAtomicType(element) {
  if (!element || !this._DOM.isElementNode(element)) {
    return null;
  }
  // * Pieces made by cutting an element are only a way to cut it.
  if (this.isCutPiece(element) || this.isWrappedTextLine(element) || this.isWrappedTextGroup(element)) {
    return null;
  }
  // * The user decides first: a block listed as media is media, whatever
  // * it holds and whatever its height.
  if (this.isMarkedMedia(element)) {
    return 'media';
  }
  // * A shadow host draws its shadow tree, which the layout does not see:
  // * the children of the host are not what is drawn (they are drawn only
  // * through a slot, inside the layout of the shadow tree). The layout can
  // * neither split it nor change what is in it, so it is placed whole, and
  // * reduced when it is taller or wider than the page. This holds also for
  // * a host whose slot holds a long text, such as a web component around
  // * an article: the text is reduced to one page. Only the author of the
  // * component knows how its children and its shadow tree go together, so
  // * splitting by the children in a slot would be a guess (the decision
  // * and its reasons are in docs/MEDIA_POLICY.md).
  // TODO(closed-shadow-root): a closed shadow root cannot be seen from the
  // document, so its host is not found here and is laid out by its
  // children, which are not what is drawn (see docs/UNSUPPORTED.md).
  if (element.shadowRoot) {
    return 'unimplemented';
  }
  // * A formula is text, even when it is drawn with an SVG (see isFormula).
  // * A MathML formula on its own line is measured through its wrapper
  // * (see wrapBlockMathFormulas).
  if (this.isFormula(element) || this.isFormulaWrapper(element)) {
    return 'unimplemented';
  }
  // * A block whose height is set holds its own size, and the layout works
  // * with the block, not with its content. An element that must not be
  // * left at the bottom of a page, such as a heading, and an element that
  // * the user does not allow to split keep their own rules (see below).
  if (!this.isNoHanging(element) && !this.isProtected(element) && this.isSizedBlock(element)) {
    return 'sized';
  }
  const replaced = this.resolveReplacedElement(element, { prefer: 'first' });
  // * An image in a cell of a table or a grid with a set height is laid out
  // * by the table or the grid, which fits that height to the page (see
  // * holdsSetCellAroundMedia).
  if (replaced && this.holdsSetCellAroundMedia(element, replaced)) {
    return null;
  }
  // * A block around an image is a sized block too when a wrapper on the
  // * way from the block to the image holds its own height (see
  // * holdsHeightAroundMedia).
  if (replaced && !this.isNoHanging(element) && !this.isProtected(element)
    && this.holdsHeightAroundMedia(element, replaced)) {
    return 'sized';
  }
  if (replaced || this.isMediaWithCaption(element)) {
    return 'media';
  }
  if (this.isEmptyBox(element)) {
    return 'box';
  }
  // * An element that must not be left at the bottom of a page, such as
  // * a heading, goes to the next page with the content after it.
  if (this.isNoHanging(element)) {
    return null;
  }
  if (this.isProtected(element)) {
    return 'protected';
  }
  const tag = this._DOM.getElementTagName(element);
  // * A table or a grid of the document that the library keeps whole, such
  // * as a short table in a table cell or a short grid in a grid
  // * (see unsupported.js); not a part of a cut table (see the cutPiece mark).
  if (this.isNoBreak(element) && (tag === 'TABLE' || this.isGrid(element))) {
    return 'unimplemented';
  }
  // LEGACY(nested-grid): only a table.
  // if (tag === 'TABLE' && this.isNoBreak(element)) {
  //   return 'unimplemented';
  // }
  if (FORM_TAGS.has(tag)) {
    return 'unimplemented';
  }
  // * The wrapper of a reduced block is an inline-block made by the library
  // * (see fitElementWithinHeight); it is not an element of the document.
  if (!this.isNeutral(element) && this.isInlineBlock(element)) {
    return 'unimplemented';
  }
  return null;
}

/**
 * Whether an element is the wrapper of a MathML formula on its own line
 * (see wrapBlockMathFormulas).
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isFormulaWrapper(element) {
  if (!this.isNeutral(element)) {
    return false;
  }
  const children = this.getFlowChildren(element);
  return children.length === 1 && this.isFormula(children[0]);
}

/**
 * Whether a wrapper on the way from a block to its image holds its own
 * height: a set height (see hasSetHeight), or the rows of a grid with set
 * heights (see hasRowsOfSetHeights). The block itself counts too.
 *
 * An image is placed by reducing the image itself, and the wrappers around
 * it are expected to follow it. A wrapper that holds its height does not:
 * it keeps its height around the reduced image, and it can run past the
 * bottom of the page. So such a block is laid out as a block with a set
 * height (sized): placed whole and reduced as a whole, with the wrapper in
 * it. The cells of a table or a grid do not get a set height of their own
 * (see hasSetHeight), but the rows of a grid around a cell do.
 *
 * An image that is the block itself has no wrapper on the way. The elements
 * above it hold the document or a part of it, and their height says nothing
 * about the image.
 *
 * @this {Node}
 * @param {Element} element - the block
 * @param {Element} media - its image (see resolveReplacedElement)
 * @returns {boolean}
 */
export function holdsHeightAroundMedia(element, media) {
  if (element === media) {
    return false;
  }
  for (let current = media.parentElement; current; current = current.parentElement) {
    if (this.hasSetHeight(current) || this.hasRowsOfSetHeights(current)) {
      return true;
    }
    if (current === element) {
      break;
    }
  }
  return false;
}

/**
 * Whether an element has a height that the styles or the attribute height
 * set: a height or a minimum height with a length that is not zero, or the
 * attribute. It does not tell whether the element stands at that height
 * (see hasSetHeight for a block).
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasSetHeightValue(element) {
  return this._DOM.hasAttribute(element, 'height')
    || ['height', 'min-height'].some(property => /[1-9]/.test(this.getStyleValue(element, property)));
}

/**
 * Whether a cell of a table or a grid with a set height (see
 * hasSetHeightValue) stands on the way from a block to its image. A cell
 * gets no set height of its own as a block (see hasSetHeight), but its
 * table or grid keeps the row at that height. Such a block is not an
 * image: the table or the grid lays it out, and fits the set height to the
 * room of a part (see _fitSetHeightsToParts in rowSplitter.js). As an
 * image, only the image would be reduced, and the cell would keep its
 * height around it.
 *
 * For an image that is the block itself, only its parent can be such a
 * cell: the elements further up are not on a way from the block to it.
 *
 * @this {Node}
 * @param {Element} element - the block
 * @param {Element} media - its image (see resolveReplacedElement)
 * @returns {boolean}
 */
export function holdsSetCellAroundMedia(element, media) {
  for (let current = media.parentElement; current; current = current.parentElement) {
    if (this.isStructureCell(current) && this.hasSetHeightValue(current)) {
      return true;
    }
    if (current === element || element === media) {
      break;
    }
  }
  return false;
}

/**
 * Whether a grid sets the heights of its rows (grid-template-rows): its
 * row tracks keep their height, whatever the cells hold.
 *
 * The value is read as the styles set it (getSetStyleValue), not as the
 * layout made it: the layout gives every track in pixels, also the rows the
 * grid makes for its cells. The set value is "none" for a grid without a
 * template of rows and "auto" for a row sized by its content; lengths such
 * as em come in pixels. A row has a set height when its size has a length
 * in pixels, also as the least size of minmax(). Percents and fr are not
 * counted: in a grid without a set height they work as auto, as a height
 * in percents of a block says nothing about print (see hasSetHeight).
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasRowsOfSetHeights(element) {
  if (!this.isGrid(element)) {
    return false;
  }
  const rows = this.getSetStyleValue(element, 'grid-template-rows');
  return (rows.match(/\d*\.?\d+px/g) || []).some(size => parseFloat(size) > 0);
}

/**
 * Whether a block is a box: it has no content in the flow, neither
 * elements nor text, and it has a height. The layout would split such
 * a block by its children, but it has none, so it is placed whole. Such
 * blocks are made for the design of a page, as a place for a chart that is
 * drawn in layers out of the flow, or in tests.
 *
 * Where the height comes from does not matter: it may be set (see
 * hasSetHeight), or come from the padding, the border, a ::before element
 * or a shadow tree (see hasDrawnHeight). Without a type, such a block
 * would be moved to the next page as it is, and a block taller than a page
 * would go past its bottom (see docs/OVERFLOW.md).
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isEmptyBox(element) {
  return !this.hasFlowContent(element)
    && (this.hasSetHeight(element) || this.hasDrawnHeight(element));
}

/**
 * Whether an element takes a height in the layout by itself, from any
 * source: a set height, the padding, the border, a ::before element or a
 * shadow tree. Only reads.
 * Most of the elements that hasSetHeight leaves out are left out here too,
 * for the same reasons: an element with display: contents has no box of its
 * own, tables, grids and the cells of a structure have their own rules, and
 * the wrappers of the library are not elements of the document. An inline
 * element is not left out: a height cannot be set on it, but it can draw
 * one, as a custom element, inline by default, draws its shadow tree.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasDrawnHeight(element) {
  if (this.isNeutral(element)) {
    return false;
  }
  const style = this._DOM.getComputedStyle(element);
  return (style.display === 'inline' || holdsOwnHeight.call(this, element, style))
    && this._DOM.getElementOffsetHeight(element) > 0;
}

/**
 * Whether the padding and the border of a block above its content are
 * taller than the room `top`, or the ones below its content are taller
 * than the room `bottom`. Only reads the computed style.
 * A page break is inserted between the children of a block, so these
 * spaces stay in one piece: such a block cannot be split by its children
 * (see docs/UNSUPPORTED.md). The elements that hasDrawnHeight leaves out
 * are left out here too: the vertical padding of an inline element takes
 * no room in the layout, and tables, grids and the cells of a structure
 * have their own rules.
 *
 * @this {Node}
 * @param {Element} element
 * @param {{ top: number, bottom: number }} room
 * @returns {boolean}
 */
export function hasEdgeTallerThan(element, { top, bottom }) {
  if (this.isNeutral(element)) {
    return false;
  }
  const style = this._DOM.getComputedStyle(element);
  if (!holdsOwnHeight.call(this, element, style)) {
    return false;
  }
  const above = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0);
  const below = (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
  return above > top || below > bottom;
}

/**
 * The padding and border above (`side` 'top') or below ('bottom') the content
 * of a block that must be cut off it into a piece of their own (see
 * _cutEdge in pages.js), or null (see "An edge that is too tall" in
 * docs/OVERFLOW.md).
 *
 * The edges of the block and of the wrappers in it that begin with its first
 * content, or end with its last content, count together. They are too tall
 * when they do not fit a page together with the smallest content that must
 * stay with them: the lines of a text that are kept together, a short text as
 * a whole, or an element that cannot be split. Such an element may be reduced
 * to fit next to the edges, within the limits of an image (see
 * canReduceBlockIntoSpace).
 *
 * @this {Node}
 * @param {Element} element
 * @param {Object} params
 * @param {'top'|'bottom'} params.side
 * @param {number} params.room - the room of a page for the edges and the
 *   content
 * @param {number} params.fullWidth - the width of a page
 * @param {Element} params.root
 * @returns {{ wrappers: Element[], unsplittable: boolean }|null} the block
 *   and the wrappers in it down to the last one with such an edge, from the
 *   outer to the inner one; and whether the block holds nothing but the one
 *   smallest content, so that there is nothing to split it by
 */
export function findEdgeToCut(element, { side, room, fullWidth, root }) {
  const cutMark = side === 'top' ? 'cleanTopCut' : 'cleanBottomCut';
  // * A block is cut once: the edge is removed by the cut.
  if (this.isNeutral(element) || this.hasMark(element, cutMark)) {
    return null;
  }
  const style = this._DOM.getComputedStyle(element);
  if (!holdsOwnHeight.call(this, element, style) || !getEdge(style, side)) {
    return null;
  }

  // * Down the first or the last children to the content next to the edge.
  // * Only styles are read.
  const chain = [{ wrapper: element, style }];
  let content = null;
  let isOnlyContent = true;
  // * The same for the wrappers around the innermost one: nothing stands
  // * next to the inner wrappers.
  let isOnlyWrapper = true;
  for (;;) {
    const { wrapper } = chain.at(-1);
    const nodes = [...this._DOM.getChildNodes(wrapper)].filter(node => this._DOM.isElementNode(node)
      ? !this.isSTYLE(node) && !this.shouldSkipFlowElement(node, { context: 'findEdgeToCut' })
      : this.isSignificantTextNode(node));
    const next = side === 'top' ? nodes[0] : nodes.at(-1);
    if (!next) {
      // * An empty block holds nothing to cut its edge from.
      if (chain.length === 1) return null;
      content = chain.pop().wrapper;
      break;
    }
    isOnlyContent &&= nodes.length === 1;
    if (!this._DOM.isElementNode(next)) break;
    if (this.getAtomicType(next)) {
      content = next;
      break;
    }
    const nextStyle = this._DOM.getComputedStyle(next);
    if (!holdsOwnHeight.call(this, next, nextStyle)) {
      // * A table or a grid is content; an inline element is the text of
      // * its wrapper.
      content = nextStyle.display === 'inline' || nextStyle.display === 'contents' ? null : next;
      break;
    }
    if (this.isFlexRow(next, nextStyle)) {
      content = next;
      break;
    }
    isOnlyWrapper &&= nodes.length === 1;
    chain.push({ wrapper: next, style: nextStyle });
  }

  const edge = chain.reduce((sum, item) => sum + getEdge(item.style, side), 0);
  const lastWithEdge = chain.findLastIndex(item => getEdge(item.style, side));
  const wrappers = chain.slice(0, lastWithEdge + 1).map(item => item.wrapper);

  // * The margins between the wrappers do not count: a page can be broken
  // * there. Above the content, a break removes the margin before the content
  // * too. Below it, the margin between the content and the edge of its
  // * wrapper stays with them, so it is measured and counted with the edges.
  let space = edge;
  const inner = chain[lastWithEdge + 1]?.wrapper || content;
  if (side === 'bottom' && inner) {
    const last = chain[lastWithEdge];
    space += Math.max(0, this.getBottom(last.wrapper, root)
      - this.getBottom(inner, root) - getEdge(last.style, side));
  }

  if (content && this.getAtomicType(content)) {
    const height = this._DOM.getElementOffsetHeight(content);
    const fits = space + height <= room || this.canReduceBlockIntoSpace({
      space: room - space,
      height,
      fullWindow: room,
      width: this._DOM.getElementBCR(content).width,
      fullWidth,
      element: content,
    });
    return fits ? null : { wrappers, unsplittable: isOnlyContent };
  }

  // * The text of the innermost wrapper, or a table or a grid in it.
  const { wrapper, style: wrapperStyle } = chain.at(-1);
  // * Measuring the text changes the document and costs a layout. Most edges
  // * are a few pixels: then even the most lines that a split keeps together,
  // * counted from the styles, fit next to them. A `normal` line height is
  // * less than twice the font size.
  // TODO(perf-review): the estimate counts the line height of the wrapper,
  // * as getLineHeight does. Twice the font size for `normal` is an
  // * assumption about fonts, not a rule.
  // * The part that getSmallestText returns is never taller than these lines,
  // * for a text as for a table or a grid.
  const lineHeight = parseFloat(wrapperStyle.lineHeight) || 2 * parseFloat(wrapperStyle.fontSize);
  if (space + lineHeight * this._paragraph._minParagraphBreakableLines <= room) {
    return null;
  }
  const { height: smallest, isShort } = getSmallestText.call(this, wrapper, wrapperStyle, content);
  if (space + smallest <= room) {
    return null;
  }
  // * A text too short to be split, all that the block holds, is reduced
  // * together with its edge, as an atomic element is: only an edge of more
  // * than half a page is cut off.
  if (isShort && isOnlyWrapper && !content && space <= room / 2) {
    return null;
  }
  return { wrappers, unsplittable: isOnlyContent && isShort };
}

/**
 * The smallest part of the text of an element that a split does not break:
 * the lines that stay together, or the whole of a short paragraph. A table
 * or a grid in the element (content) is taken whole.
 *
 * @this {Node}
 * @returns {{ height: number, isShort: boolean }} the height of that part,
 *   and whether it is the whole of the text
 */
function getSmallestText(wrapper, style, content) {
  const height = content
    ? this._DOM.getElementOffsetHeight(content)
    : this._DOM.getElementOffsetHeight(wrapper) - getEdge(style, 'top') - getEdge(style, 'bottom');
  const lineHeight = this.getLineHeight(wrapper);
  const lines = Math.round(height / lineHeight);
  const isShort = lines < this._paragraph._minParagraphBreakableLines;
  return { height: isShort ? height : this._paragraph._minParagraphLeftLines * lineHeight, isShort };
}

/**
 * Where the first piece of an element ends: the lines at the start of its
 * first text, with the edges and the margins above them.
 *
 * Returns null when the element starts with content that is not text, such
 * as an image, a table or a grid: an image is reduced to fit, and a table is
 * split by its own rules.
 *
 * @this {Node}
 * @param {Element} element
 * @param {Element} root
 * @returns {number|null}
 */
export function getFirstPieceBottom(element, root) {
  for (let current = element; ;) {
    const style = this._DOM.getComputedStyle(current);
    if (this.getAtomicType(current) || !holdsOwnHeight.call(this, current, style) || this.isFlexRow(current, style)) {
      return null;
    }
    const first = [...this._DOM.getChildNodes(current)].find(node => this._DOM.isElementNode(node)
      ? !this.isSTYLE(node) && !this.shouldSkipFlowElement(node, { context: 'getFirstPieceBottom' })
      : this.isSignificantTextNode(node));
    if (!first) {
      return null;
    }
    const firstDisplay = this._DOM.isElementNode(first) && this._DOM.getComputedStyle(first).display;
    if (!firstDisplay || firstDisplay === 'inline' || firstDisplay === 'contents') {
      return this.getTop(current, root) + getEdge(style, 'top')
        + getSmallestText.call(this, current, style, null).height;
    }
    current = first;
  }
}

/** The padding and the border on one side, from a computed style. */
function getEdge(style, side) {
  return side === 'top'
    ? (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0)
    : (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
}

/**
 * Whether a block is one illustration with its caption. It is placed as one
 * block, so that the caption is not separated from the picture.
 *
 * A caption is known only by its tag or by the config: a FIGURE that holds
 * one media block and a FIGCAPTION right before or after it, or a block that
 * holds one media block and a caption that the user lists
 * (data-caption-selectors, see groupCaptionsWithMedia). The FIGURE is the
 * HTML standard, and docutils and Sphinx make this markup from an RST
 * figure. A short text next to an image in an ordinary block is not
 * a caption: such markup is common in documents, and that block is laid
 * out as usual. The length of the caption does not matter: in RST,
 * a caption can hold a legend of several paragraphs.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isMediaWithCaption(element) {
  return Boolean(getCaptionedMedia.call(this, element));
}

/**
 * The media element of a figure with its caption (see isMediaWithCaption),
 * or null when the element is not such a figure: the image in the media
 * block, or the media block itself when the user lists it as media and it
 * holds no single image.
 *
 * @this {Node}
 */
function getCaptionedMedia(element) {
  const children = this.getFlowChildren(element);
  if (children.length !== 2) {
    return null;
  }
  const isFigure = this._DOM.getElementTagName(element) === 'FIGURE';
  const caption = children.find(child => this.isMarkedCaption(child)
    || (isFigure && this._DOM.getElementTagName(child) === 'FIGCAPTION'));
  const media = children.find(child => child !== caption);
  if (!caption || !media) {
    return null;
  }
  return this.resolveReplacedElement(media, { prefer: 'first' })
    || (this.isMarkedMedia(media) ? media : null);
}

/**
 * Puts each caption that the user lists (data-caption-selectors) together
 * with the media block right before it or, if there is none, right after
 * it, so that the two are placed as one block (see isMediaWithCaption).
 * When their parent holds other content too, the two are wrapped in
 * a neutral block. A caption with no media block next to it is ordinary
 * text, and nothing is done with it.
 * Runs before the pages are calculated. Returns the blocks that hold the
 * pairs.
 *
 * @this {Node}
 * @param {Element[]} captions
 * @returns {Element[]}
 */
export function groupCaptionsWithMedia(captions) {
  const isMedia = (element) => Boolean(element) && !this.isMarkedCaption(element)
    && (this.isMarkedMedia(element) || Boolean(this.resolveReplacedElement(element, { prefer: 'first' })));
  const groups = [];
  captions.forEach(caption => {
    const parent = this._DOM.getParentNode(caption);
    groupMediaRows.call(this, parent, isMedia);
    const siblings = this.getFlowChildren(parent);
    const index = siblings.indexOf(caption);
    if (index < 0) return;
    const before = siblings[index - 1];
    const after = siblings[index + 1];
    const media = isMedia(before) ? before : (isMedia(after) ? after : null);
    if (!media) return;
    if (siblings.length === 2) {
      groups.push(parent);
      return;
    }
    const group = this.createNeutral();
    group.style.display = 'block';
    const [first, second] = media === before ? [media, caption] : [caption, media];
    this._DOM.insertBefore(first, group);
    this._DOM.insertAtEnd(group, first, second);
    groups.push(group);
  });
  return groups;
}

/**
 * Prepares each figure with several images and one caption (FIGURE with
 * FIGCAPTION) for the layout. Such a figure may be cut between its images,
 * but its caption is not left without the image next to it:
 * - images that stand side by side in one line are one picture for the
 *   reader, so they are wrapped in a block that is placed like an image
 *   (see groupMediaRows);
 * - the caption is placed together with the image, or the line of images,
 *   right before it, or right after it if it comes first
 *   (see groupCaptionsWithMedia).
 * The other images are blocks of their own, and the figure is cut between
 * them as any block is cut between its children. The images of the figure
 * on one page are reduced together, with one scale (see
 * getFigureImagesAbove). A figure with one image and its caption is placed
 * as one block as it is (see isMediaWithCaption).
 * Runs before the pages are calculated.
 *
 * @this {Node}
 * @param {Element} root
 * @returns {Element[]} the blocks that hold a caption with its image
 */
export function groupFigures(root) {
  const captions = [...this._DOM.getAll('figcaption', root)].filter(caption => {
    const figure = this._DOM.getParentNode(caption);
    return this._DOM.getElementTagName(figure) === 'FIGURE' && !this.isMediaWithCaption(figure);
  });
  captions.forEach(caption => {
    this.markCaption(caption);
    this.markFigure(this._DOM.getParentNode(caption));
  });
  return this.groupCaptionsWithMedia(captions);
}

/**
 * The images of a figure with several images (see groupFigures) that stand
 * above the given block of the figure on the same page.
 *
 * A figure on one page is one picture for the reader, and its author has
 * likely aligned its images: their edges, their sizes. So when a block of
 * the figure must get lower to stay on the page, all the images of the
 * figure on that page are reduced with one scale, not only the image of
 * that block, and what was aligned stays aligned. Whether the block stays
 * on the page is decided by the block alone, by the rules of its type (see
 * canReduceBlockIntoSpace); the images above only share the reduction, so
 * each of them is reduced less. A figure that is cut
 * between pages is a separate picture on each page, and each part has its
 * own scale. The images on the page before are not changed.
 *
 * Returns the parts to reduce (see getReducedPart), in the order of the
 * figure, or an empty list when the block is not in such a figure.
 *
 * @this {Node}
 * @param {Element} block - an atomic element of the media type
 * @param {Element} root - the element the tops are measured from
 * @param {number} pageTop - the top of the current page, or of the current
 *   part of a table cell, in the root
 * @param {(element: Element) => number} [top] - measures the top of an
 *   element in the root, the way the caller measures pageTop
 * @returns {{ target: Element, height: number }[]}
 */
export function getFigureImagesAbove(block, root, pageTop, top = (element) => this.getTop(element, root)) {
  let item = block;
  let figure = this._DOM.getParentNode(item);
  while (figure && figure !== root && !this.isFigure(figure)) {
    item = figure;
    figure = this._DOM.getParentNode(item);
  }
  if (!figure || figure === root) {
    return [];
  }
  const children = this.getFlowChildren(figure);
  return children.slice(0, children.indexOf(item))
    .filter(child => this.getAtomicType(child) === 'media' && top(child) >= pageTop)
    .map(child => this.getReducedPart(child))
    .map(({ target, height }) => ({ target, height }));
}

/**
 * Wraps the media children of a parent that stand side by side in one line,
 * such as images of a figure, in a neutral block for each line, and marks
 * the block as media, so that it is placed like one image (see
 * getAtomicType). The children are in one line when each one starts above
 * the bottom of the one before it. The text between them, such as the
 * spaces between inline images, goes into the block too, so the line looks
 * the same.
 *
 * @this {Node}
 * @param {Element} parent
 * @param {(element: Element) => boolean} isMedia
 */
function groupMediaRows(parent, isMedia) {
  const children = this.getFlowChildren(parent);
  let row = [];
  const flush = () => {
    if (row.length > 1) {
      const first = row[0];
      const last = row.at(-1);
      const nodes = [];
      for (let node = first; node; node = node.nextSibling) {
        nodes.push(node);
        if (node === last) break;
      }
      const group = this.createNeutral();
      group.style.display = 'block';
      this._DOM.insertBefore(first, group);
      this._DOM.insertAtEnd(group, ...nodes);
      this.markMedia(group);
    }
    row = [];
  };
  children.forEach(child => {
    if (!isMedia(child)) {
      flush();
      return;
    }
    const previous = row.at(-1);
    if (previous && this._DOM.getElementBCR(child).top >= this._DOM.getElementBCR(previous).bottom - 1) {
      flush();
    }
    row.push(child);
  });
  flush();
}

/**
 * The part of an atomic block that is reduced when the block must get
 * lower: for a block of the media type, only its image (see getMediaBox),
 * and for other blocks, the block itself.
 *
 * A block of the media type is an image with its wrappers, or a figure
 * with its caption. The text of the caption and the padding and borders of
 * the wrappers keep their size: a reduced caption is hard to read, and
 * thinner frames do not make the picture clearer. So only the image is
 * reduced, and the block gets lower by as much as the image does.
 *
 * Returns { target, height, fixed, isImage }:
 * - target: the element to reduce (see fitElementWithinHeight);
 * - height: its height;
 * - fixed: the height of the block that does not change, around the
 *   target. The space for the target is the space for the block less this;
 * - isImage: the target is the image, not the whole block.
 * The block itself is returned when it holds no image that can be
 * measured.
 *
 * @this {Node}
 * @param {Element} block - an atomic element (see getAtomicType)
 * @param {number} [blockHeight] - the height of the block on the page, if
 *   it is measured with the space after it
 * @returns {{ target: Element, height: number, fixed: number, isImage: boolean }}
 */
export function getReducedPart(block, blockHeight = this._DOM.getElementOffsetHeight(block)) {
  const whole = { target: block, height: blockHeight, fixed: 0, isImage: false };
  if (this.getAtomicType(block) !== 'media') {
    return whole;
  }
  const media = this.resolveReplacedElement(block, { prefer: 'first' }) || getCaptionedMedia.call(this, block);
  const box = media && this.getMediaBox(media);
  if (!box) {
    return whole;
  }
  const height = this._DOM.getElementOffsetHeight(box);
  if (!(height > 0) || height > blockHeight) {
    return whole;
  }
  return { target: box, height, fixed: blockHeight - height, isImage: true };
}

/**
 * The part of an atomic block that is reduced when the block must get
 * lower, as getReducedPart finds it, with the heights measured exactly
 * (see getHeight).
 *
 * It replaces getReducedPart in the code that measures exactly: the
 * reduction of a block is planned from its height and from how far it goes
 * past the bottom of a part, and that distance is measured exactly. With
 * a height rounded to a whole pixel, the planned height is up to half
 * a pixel off, and the block may end below the part.
 * The heights are those of the boxes as they are printed: a block that is
 * already reduced gives its reduced height (see fitElementWithinHeightExactly
 * for how it is reduced again).
 *
 * @this {Node}
 * @param {Element} block - an atomic element (see getAtomicType)
 * @param {number} [blockHeight] - the height of the block on the page, if
 *   it is measured with the space after it
 * @returns {{ target: Element, height: number, fixed: number, isImage: boolean }}
 */
export function getReducedPartExact(block, blockHeight = this.getHeight(block)) {
  const whole = { target: block, height: blockHeight, fixed: 0, isImage: false };
  if (this.getAtomicType(block) !== 'media') {
    return whole;
  }
  const media = this.resolveReplacedElement(block, { prefer: 'first' }) || getCaptionedMedia.call(this, block);
  const box = media && this.getMediaBox(media);
  if (!box) {
    return whole;
  }
  const height = this.getHeight(box);
  if (!(height > 0) || height > blockHeight) {
    return whole;
  }
  return { target: box, height, fixed: blockHeight - height, isImage: true };
}

// * Units of a height that do not describe the block in the document:
// * percents and the units of the screen or of a container (vh, svh, cqh...).
const LAYOUT_HEIGHT_UNIT = /%|\d(?:[sld]?v(?:h|w|i|b|min|max)|cq(?:h|w|i|b|min|max))\b/;

/**
 * Whether the height of a block is set by CSS, in its style attribute or
 * by a stylesheet, so that the block holds a size of its own. A height and
 * a minimum height both count: either of them holds the space of the
 * block. A minimum height holds it only when the block stands at that
 * height, that is, when its content is lower; a block whose content is
 * taller than its minimum height is as tall as its content, and it is laid
 * out by its content. Such a block is placed whole: an empty one
 * is a box (see isEmptyBox), one with content is a sized block
 * (see isSizedBlock).
 *
 * Only a height that describes the block in the document counts: a length
 * in absolute units (px, cm, mm, in, pt...) or in units of the font (em,
 * rem, lh...). A height that does not:
 * - in percents or in units of the screen or of a container (100%, 100vh):
 *   it makes the block fill a screen or a frame of a page layout, such as
 *   the main area of a site; for a printed document it says nothing;
 * - a keyword (auto, fit-content, min-content...): the height follows the
 *   content.
 * Not counted:
 * - tables and grids: they are cut by their own rules;
 * - a row or a cell of a table-like structure, or a grid item
 *   (isStructureCell): its size comes from the structure; a cell set taller
 *   than a page loses that height (see releaseTallCells);
 * - an inline element: a height does not apply to it;
 * - an element made by the library, such as the wrapper of a reduced block.
 *
 * The height in the style attribute is read as it was written. The height
 * set by a stylesheet is read with computedStyleMap() (see
 * getSetStyleValue), which tells a set value from "auto" and keeps
 * percents, but gives a height in units of the screen in pixels. Such
 * heights are removed before the layout (see releaseScreenHeights), so
 * they are not taken for heights in pixels here. In a browser without
 * computedStyleMap(), only the style attribute is checked.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasSetHeight(element) {
  if (this.isNeutral(element)) {
    return false;
  }
  const style = this._DOM.getComputedStyle(element);
  const holdsHeight = this.isDocumentLength(this.getStyleValue(element, 'height'))
    || (this.isDocumentLength(this.getStyleValue(element, 'min-height'))
      && this._DOM.getElementOffsetHeight(element) <= (parseFloat(style.minHeight) || 0) + 1);
  if (!holdsHeight) {
    return false;
  }
  return holdsOwnHeight.call(this, element, style);
}

/**
 * Whether an element is a block that can hold a height of its own (see
 * hasSetHeight for the elements that cannot).
 *
 * @this {Node}
 * @param {Element} element
 * @param {CSSStyleDeclaration} style
 * @returns {boolean}
 */
function holdsOwnHeight(element, style) {
  return style.display !== 'inline' && style.display !== 'contents'
    && !this.isTableNode(element, style) && !this.isTableLikeNode(element, style)
    && !this.isStructureCell(element, style)
    && style.display !== 'grid' && style.display !== 'inline-grid';
}

/**
 * The value of a CSS property of an element as it was set: from its style
 * attribute as it was written, or from a stylesheet (see getSetStyleValue).
 *
 * @this {Node}
 * @param {Element} element
 * @param {string} property
 * @returns {string}
 */
export function getStyleValue(element, property) {
  return element.style?.getPropertyValue(property)
    || this.getSetStyleValue(element, property);
}

/**
 * The value of a CSS property that the styles give to an element before
 * the layout, as a string, or an empty string in a browser without
 * computedStyleMap().
 *
 * It is read with computedStyleMap(). It gives the value that the rules
 * set, after the cascade: "auto" stays "auto", percents and calc() with
 * percents stay as they are, and units that do not depend on the layout
 * (vh, em, cm) are turned into pixels. getComputedStyle() gives another
 * thing: the size that the element got in the layout, always in pixels,
 * so it cannot tell a set height from a height of the content.
 *
 * It is cheap: the browser only works out the styles that changed since
 * the last read, and does not lay out the page again. getComputedStyle()
 * lays out the page for each read of a size.
 *
 * computedStyleMap() exists in Chrome and other browsers built on Chromium
 * (Edge, Opera) and in Safari, but not in Firefox. The library prints in
 * Chrome, so this is enough. In Firefox the checks that need it see no
 * set value.
 *
 * @this {Node}
 * @param {Element} element
 * @param {string} property
 * @returns {string}
 */
export function getSetStyleValue(element, property) {
  return (typeof element.computedStyleMap === 'function'
    ? element.computedStyleMap().get(property)?.toString()
    : '')
    || '';
}

/**
 * Removes the heights and minimum heights set in units of the screen or of
 * a container (100vh, 50svh, calc(100vh - 20px), 10cqh) from the elements
 * of the content flow: such a height becomes "auto", and the block is laid
 * out by its content.
 *
 * A height in units of the screen makes a block fill the window of the
 * browser, such as the frame of a site with its own scrolling. The window
 * is not a page, so for a printed document such a height says nothing.
 * Kept, it holds a block taller than its content, and the empty part of it
 * can run off the page. It also cannot be told from a height in pixels
 * later: computedStyleMap() gives both in pixels. So it is removed before
 * the layout, as a part of the usual work and without a warning: it is
 * common on sites and is not a mistake of the author.
 *
 * The heights are found by the rules of the stylesheets that set them
 * (getScreenUnitRules) and by the style attribute, so only the elements
 * that these rules select are checked, not all elements. A rule can select
 * an element and still not give it its height, when a more specific rule
 * sets another one; that height is kept (see findValuesFromRules).
 *
 * @this {Node}
 * @param {Element} root - the content flow
 * @returns {Element[]} the elements whose height was removed
 */
export function releaseScreenHeights(root) {
  const candidates = [];
  this.getScreenUnitRules().forEach(({ selector, property, value }) => {
    queryAll(root, selector).forEach(element => {
      // * The style attribute wins over the rule; it is checked below.
      if (!element.style.getPropertyValue(property)) {
        candidates.push({ element, property, value });
      }
    });
  });
  const found = this.findValuesFromRules(candidates);
  [...this._DOM.getAll('[style]', root)].forEach(element => {
    ['height', 'min-height'].forEach(property => {
      if (SCREEN_UNIT.test(element.style.getPropertyValue(property))) {
        found.push({ element, property });
      }
    });
  });
  found.forEach(({ element, property }) => {
    this._DOM.setStyles(element, { [property]: ['auto', 'important'] });
  });
  const released = [...new Set(found.map(({ element }) => element))];
  _isDebug(this) && released.length && console.log('released heights in units of the screen', released);
  return released;
}

/**
 * Of the given rules, the ones that give their element its value of the
 * property: { element, property, value } items, where the value is the
 * value of the rule.
 *
 * The value of the rule is put into the style attribute of the element for
 * a moment, with "!important" so that no rule of a stylesheet wins over it,
 * and the value that the styles give is read before and after
 * (getSetStyleValue). If the two are the same, the element has the value
 * of the rule. So each value is worked out by the browser in the place of
 * the element: percents from its parent, "em" from its font, "cqh" from
 * its container. The style attribute is then put back as it was.
 *
 * All elements are checked at once: first all values are read, then all
 * are written, then all are read again. So the browser works out the
 * styles twice for all of them, not twice for each. This can be done
 * because a height is not inherited: a value written to one element does
 * not change what is read from another. When two rules select the same
 * element, they are checked in turns.
 *
 * In a browser without computedStyleMap(), both reads are empty, and each
 * rule is taken as the value of its element.
 *
 * @this {Node}
 * @param {{ element: Element, property: string, value: string }[]} candidates
 * @returns {{ element: Element, property: string, value: string }[]}
 */
export function findValuesFromRules(candidates) {
  const found = [];
  let pending = candidates;
  while (pending.length) {
    // * One turn holds each element and property once.
    const taken = new Map();
    const turn = [];
    const next = [];
    pending.forEach(candidate => {
      const properties = taken.get(candidate.element) || new Set();
      (properties.has(candidate.property) ? next : turn).push(candidate);
      properties.add(candidate.property);
      taken.set(candidate.element, properties);
    });
    const hadStyle = turn.map(({ element }) => element.hasAttribute('style'));
    const before = turn.map(({ element, property }) => this.getSetStyleValue(element, property));
    turn.forEach(({ element, property, value }) => element.style.setProperty(property, value, 'important'));
    const probe = turn.map(({ element, property }) => this.getSetStyleValue(element, property));
    turn.forEach(({ element, property }, index) => {
      element.style.removeProperty(property);
      if (!hadStyle[index] && !element.getAttribute('style')) {
        element.removeAttribute('style');
      }
    });
    turn.forEach((candidate, index) => {
      if (before[index] === probe[index]) {
        found.push(candidate);
      }
    });
    pending = next;
  }
  return found;
}

/**
 * The rules of the stylesheets of the page that set a height or a minimum
 * height in units of the screen or of a container, collected once:
 * { selector, property, value }. Rules inside @media that does not apply
 * now are left out. A stylesheet from another site cannot be read, and its
 * rules are not collected.
 *
 * @this {Node}
 * @returns {{ selector: string, property: string, value: string }[]}
 */
export function getScreenUnitRules() {
  if (this._screenUnitRules) {
    return this._screenUnitRules;
  }
  const found = [];
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.media && !window.matchMedia(rule.media.mediaText).matches) {
        continue;
      }
      if (rule.selectorText && rule.style) {
        ['height', 'min-height'].forEach(property => {
          const value = rule.style.getPropertyValue(property);
          if (SCREEN_UNIT.test(value)) {
            found.push({ selector: rule.selectorText, property, value: value.trim() });
          }
        });
      }
      if (rule.cssRules) {
        collect(rule.cssRules);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (error) {
      continue;
    }
    collect(rules);
  }
  this._screenUnitRules = found;
  return found;
}

// * Units of the screen or of a container.
const SCREEN_UNIT = /\d(?:[sld]?v(?:h|w|i|b|min|max)|cq(?:h|w|i|b|min|max))\b/;

// * A selector that the browser cannot read selects nothing.
function queryAll(root, selector) {
  try {
    return [...root.querySelectorAll(selector)];
  } catch (error) {
    return [];
  }
}

/**
 * Whether a CSS length describes a size in the document: a length in
 * absolute units or in units of the font, not zero, not in percents or
 * units of the screen, and not a keyword (see hasSetHeight).
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isDocumentLength(value) {
  return Boolean(value) && /[1-9]/.test(value) && !LAYOUT_HEIGHT_UNIT.test(value);
}

/**
 * Whether a block is sized: its height is set (see hasSetHeight), and it
 * has content. The author has given the block its own size, such as a
 * chart with its legend, a card, or a frame that scrolls, so it is placed
 * as one block, not cut by its content (the 'sized' type in getAtomicType).
 * It is not reduced into the space left on a page, since it may hold text:
 * it moves to the next page. A block taller or wider than a page is reduced
 * as a whole to fit one page.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isSizedBlock(element) {
  return this.hasFlowContent(element) && this.hasSetHeight(element);
}

/**
 * Whether an element has content in the flow: elements or text.
 * Elements out of the flow, such as the absolutely positioned layers
 * of a chart, are not counted, nor elements that are not drawn (see
 * getFlowChildren). Text that is not drawn, such as the text of a shadow
 * host that no slot takes, is not counted either (see isDirectTextDrawn):
 * it takes no place on the page, as such an element does not.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasFlowContent(element) {
  if (this.getFlowChildren(element).length) {
    return true;
  }
  return [...this._DOM.getChildNodes(element)].some(node => (
    !this._DOM.isElementNode(node) && /\S/.test(node.textContent || '')
  )) && this.isDirectTextDrawn(element);
}

/**
 * Whether a block must keep its size (see _prepareNoScaleElements in pages.js):
 * the block or one of its ancestors up to the root has the noScale mark,
 * or the block contains an element that has it.
 * The marks are kept outside the DOM, so the descendants are checked
 * one by one, only when the page has no-scale elements at all.
 *
 * @this {Node}
 * @param {Element} element
 * @param {Element} [root] - where to stop looking up
 * @returns {boolean}
 */
export function isNoScaleBlock(element, root) {
  if (!element || !this._hasNoScaleElements) {
    return false;
  }
  for (let node = element; node && node !== root; node = node.parentElement) {
    if (this.isNoScale(node)) return true;
  }
  return [...element.querySelectorAll('*')].some(child => this.isNoScale(child));
}

// * A child of a shadow host is drawn only through a slot: in a wrapper of
// * the library, which has no slot attribute, no named slot takes it, and the
// * styles of the component for its slotted elements no longer apply. So such
// * an element is not wrapped. A closed shadow root cannot be seen from the
// * document: the sign of such a host is a child with the slot attribute in a
// * web component, an element with a hyphen in its name. The attribute alone
// * is no sign: markup copied out of a component keeps it, and nothing draws
// * it through a slot. The elements of the library have hyphens in their names
// * too and are no web components of the document: the content flow is the
// * parent of everything that stands right in the document.
function _isDrawnThroughSlot(element, parent) {
  return Boolean(parent.shadowRoot)
    || (parent.localName.includes('-') && !parent.localName.startsWith('html2pdf4doc-')
      && this._DOM.getAttribute(element, 'slot') !== null);
}

// * The vertical margins of a block in the wrapper collapse out of it: the
// * wrapper stands where the block is drawn, but the margins stay inside it.
// * The layout then takes the wrapper for an element with no margins: at a
// * reduction, it moves the space above to an outer wrapper while the margin
// * stays inside, and the element is drawn lower by the same space again.
// * So the wrapper takes the margins. An inline, floated or positioned
// * element keeps them: they do not collapse out of the wrapper.
function _moveMarginsToWrapper(element, wrapper) {
  const style = this._DOM.getComputedStyle(element);
  const collapses = !style.display.startsWith('inline')
    && (!style.float || style.float === 'none')
    && style.position !== 'absolute'
    && style.position !== 'fixed';
  if (!collapses) return;
  const { marginTop, marginBottom } = style;
  if (!parseFloat(marginTop) && !parseFloat(marginBottom)) return;
  this._DOM.setStyles(wrapper, { marginTop, marginBottom });
  this._DOM.setStyles(element, {
    marginTop: ['0', 'important'],
    marginBottom: ['0', 'important'],
  });
}

/**
 * Wraps each inline SVG that stands on its own in a neutral block, so that
 * the layout can measure it: an SVG element has no layout offsets
 * (offsetTop, offsetHeight), and all the measurements of the layout are
 * built on them. With the wrapper, the SVG is placed like any image.
 * Runs before the pages are calculated, so the wrappers are in place before
 * anything is measured, and the browser lays the page out once for them.
 *
 * An SVG stands on its own when it is a block, or when nothing else is in
 * its parent but white space. Then the wrapper, a plain block, takes the
 * place of the line the SVG was in, and the page looks the same; a width in
 * percent is still taken from the same width. An SVG inside a line of text,
 * such as an icon, is small and never needs to be cut, so it is left as it
 * is. An SVG inside another SVG is part of it.
 *
 * @this {Node}
 * @param {Element} root
 * @returns {Element[]} the wrappers
 */
export function wrapStandaloneSvgs(root) {
  const wrappers = [];
  this._DOM.getAll('svg', root).forEach(svg => {
    const parent = this._DOM.getParentNode(svg);
    if (!parent || parent.closest('svg')) return;
    if (_isDrawnThroughSlot.call(this, svg, parent)) return;
    // * An SVG that draws a formula is text, not a picture (see isFormula).
    if (this.isFormula(parent) || parent.closest(FORMULA_SELECTOR)) return;
    const display = this._DOM.getComputedStyle(svg).display;
    if (display === 'none') return;
    const parentDisplay = this._DOM.getComputedStyle(parent).display;
    if (parentDisplay.startsWith('inline')) return;
    const standsAlone = !display.startsWith('inline') || [...parent.childNodes].every(node => (
      node === svg
      || node.nodeType === 8 // * a comment
      || (node.nodeType === 3 && !node.textContent.trim()) // * white space
    ));
    if (!standsAlone) return;
    const wrapper = this.createNeutral();
    wrapper.style.display = 'block';
    _moveMarginsToWrapper.call(this, svg, wrapper);
    this._DOM.wrap(svg, wrapper);
    wrappers.push(wrapper);
  });
  return wrappers;
}

/**
 * Wraps each MathML formula on its own line (math with a block display)
 * in a neutral block that is not cut. A MathML element, like an SVG one,
 * has no layout offsets, so the layout measures the wrapper. The wrapper
 * holds a formula, which is placed whole (see getAtomicType and
 * isFormulaWrapper). A formula inside a line of text is part of
 * the line and is left as it is.
 * Runs before the pages are calculated, with wrapStandaloneSvgs.
 *
 * @this {Node}
 * @param {Element} root
 * @returns {Element[]} the wrappers
 */
export function wrapBlockMathFormulas(root) {
  const wrappers = [];
  this._DOM.getAll('math', root).forEach(math => {
    const parent = this._DOM.getParentNode(math);
    if (!parent || parent.closest('math, svg')) return;
    if (_isDrawnThroughSlot.call(this, math, parent)) return;
    const display = this._DOM.getComputedStyle(math).display;
    if (display === 'none' || display.startsWith('inline')) return;
    const wrapper = this.createNeutral();
    wrapper.style.display = 'block';
    this.markNoBreak(wrapper);
    _moveMarginsToWrapper.call(this, math, wrapper);
    this._DOM.wrap(math, wrapper);
    wrappers.push(wrapper);
  });
  return wrappers;
}

/**
 * The box to measure and to reduce for a media element: the element itself,
 * or for an inline SVG, its wrapper (see wrapStandaloneSvgs).
 * Returns null for an SVG that was not wrapped: it cannot be measured.
 *
 * @this {Node}
 * @param {Element} media
 * @returns {Element|null}
 */
export function getMediaBox(media) {
  if (!this.isSVG(media)) {
    return media;
  }
  const parent = this._DOM.getParentNode(media);
  return parent && this.isNeutral(parent) ? parent : null;
}

/**
 * Whether an element is a formula made by a common library: MathJax,
 * KaTeX, or MathML. A formula is text, not a picture: it is not cut
 * (see isNotBreakable), and a formula on its own line is placed whole
 * (the 'unimplemented' type in getAtomicType): it moves on, and it is
 * reduced only when it is taller than a page, so that it stays readable.
 * A formula inside a line of text is part of that line.
 * TEMPORARY: found by the outer elements these libraries make
 * (FORMULA_SELECTOR).
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isFormula(element) {
  return Boolean(element?.matches?.(FORMULA_SELECTOR));
}
