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
 *   in any case. This matters for a small block near the bottom of a page:
 *   a small reduction is better than moving it on and leaving a gap.
 *   Once the space is less than half of the window, it decides only for
 *   a block lower than about 5/8 of the window (0.5 / 0.8);
 * - the space is at least half of the full window (if the kind of block
 *   allows it). Moving the block on would leave that space empty, and
 *   a smaller block is better than a half-empty page.
 * The parameters depend on the kind of block (_blockReductionParams).
 *
 * A block that must keep its size (isNoScaleBlock) is reduced here only by
 * a few pixels (_noScaleTolerance). Otherwise it moves on, and the caller
 * fits it to the window it gets there, which is the largest it can have.
 * When the block is already in that window, for example at the top of
 * a page, the caller says so with isBestWindow, and the block is reduced
 * to fit here: moving it on would give it no more room.
 *
 * @this {Node}
 * @param {Object} params
 * @param {number} params.space - the height the block would be reduced to
 * @param {number} params.height - the height of the block
 * @param {number} params.fullWindow - the height the block would get
 *   at the top of a new page
 * @param {string} [params.kind] - 'media' (default), 'unsplitTable' or 'text'
 *   (see _blockReductionParams in node.js)
 * @param {Element} [params.element] - the block, to check whether it must
 *   keep its size
 * @param {boolean} [params.isBestWindow] - the space is the largest window
 *   the block can get
 * @param {number} [params.minRatio] - overrides the minRatio of the kind;
 *   0 allows any reduction
 * @returns {boolean}
 */
export function canReduceBlockIntoSpace({ space, height, fullWindow, kind = 'media', minRatio, element, isBestWindow = false }) {
  if (!(space > 0) || !(height > 0)) {
    return false;
  }
  if (element && this.isNoScaleBlock(element)) {
    return isBestWindow || space >= height - this._noScaleTolerance;
  }
  const params = this._blockReductionParams[kind] || this._blockReductionParams.media;
  const ratioLimit = minRatio ?? params.minRatio;
  const heightOtherwise = fullWindow > 0 ? Math.min(height, fullWindow) : height;
  const keepsEnough = space / heightOtherwise > ratioLimit;
  const getsHalfPage = params.halfPage && fullWindow > 0 && space >= fullWindow / 2;
  return keepsEnough || getsHalfPage;
}

/**
 * The kind of a block that cannot be split, for its reduction parameters
 * (see _blockReductionParams in node.js and canReduceBlockIntoSpace).
 * A table that gets here is not cut into rows: it is kept whole, so it is
 * an unsplitTable. A block treated like an image is media. Any other block
 * that is placed whole (see isWholeTextBlock) is text.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {'media' | 'unsplitTable' | 'text'}
 */
export function getBlockReductionKind(element) {
  if (this._DOM.getElementTagName(element) === 'TABLE') {
    return 'unsplitTable';
  }
  return this.isMediaLikeBlock(element) ? 'media' : 'text';
}

/**
 * Whether a block that is not an image but cannot be split is placed whole,
 * like an image, by the rules for text (see the "text" kind in
 * _blockReductionParams): never reduced into the space left on a page,
 * but moved on, and reduced to fit the page it moves to only when it is
 * taller than that page.
 * These are blocks of text kept in one piece, such as a short paragraph or
 * a block marked as not to be split.
 * Not such blocks:
 * - the lines of a paragraph that is cut between pages, and their groups,
 *   and other pieces made by cutting an element (a line of a PRE, a part of
 *   a grid row; see the cutPiece mark): they are only a way to cut the
 *   element, and they move on as they are;
 * - an element that must not be left at the bottom of a page (no-hanging,
 *   such as a heading): it goes to the next page with the content after it;
 * - a table or a grid that could not be cut: it is not text.
 *
 * @this {Node}
 * @param {Element} element - a block that cannot be split
 * @returns {boolean}
 */
export function isWholeTextBlock(element) {
  if (!element || this.isMediaLikeBlock(element)) {
    return false;
  }
  if (this.isWrappedTextLine(element) || this.isWrappedTextGroup(element) || this.isCutPiece(element)) {
    return false;
  }
  // * A table or a grid is not text, even when it could not be cut
  // * (for example, a row taller than a page, or grid features that are not
  // * supported): it keeps the way such a container is placed.
  const style = this._DOM.getComputedStyle(element);
  if (this.isTableNode(element, style) || this.isTableLikeNode(element, style)
    || style.display === 'grid' || style.display === 'inline-grid') {
    return false;
  }
  return !this.isNoHanging(element);
}

/**
 * Whether a block that cannot be split is treated like an image: it may be
 * reduced to stay in the space left on a page (see canReduceBlockIntoSpace).
 * These are the blocks that the main flow of the page treats this way
 * (see _parseNode in pages.js): a replaced element, such as IMG or SVG,
 * alone in its wrappers; a block with a height set by CSS (hasSetHeight);
 * a figure with its caption (isMediaWithCaption); and a short table inside
 * a table cell, which is kept whole (see unsupported.js).
 * Other blocks that cannot be split, such as a line of text, are never
 * reduced: they move to the next page.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isMediaLikeBlock(element) {
  if (!element || this.isFormula(element)) {
    return false;
  }
  if (this.resolveReplacedElement(element, { prefer: 'first' })) {
    return true;
  }
  // * A table of the document kept whole; not a part of a cut table
  // * (see the cutPiece mark).
  if (this.isNoBreak(element) && !this.isCutPiece(element) && this._DOM.getElementTagName(element) === 'TABLE') {
    return true;
  }
  return this.hasSetHeight(element) || this.isMediaWithCaption(element);
}

/**
 * Whether a block is one illustration with its caption. It is placed as one
 * block, so that the caption is not separated from the picture.
 *
 * A caption is known only by its tag: a FIGURE that holds one media block
 * and a FIGCAPTION right before or after it. This is the HTML standard, and
 * docutils and Sphinx make this markup from an RST figure. A short text next
 * to an image in an ordinary block is not a caption: such markup is common
 * in documents, and that block is laid out as usual. The length of the
 * caption does not matter: in RST, a caption can hold a legend of several
 * paragraphs.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function isMediaWithCaption(element) {
  if (this._DOM.getElementTagName(element) !== 'FIGURE') {
    return false;
  }
  const children = this.getFlowChildren(element);
  if (children.length !== 2) {
    return false;
  }
  const caption = children.find(child => this._DOM.getElementTagName(child) === 'FIGCAPTION');
  const media = children.find(child => child !== caption);
  return Boolean(caption && media && this.isMediaLikeBlock(media));
}

// * Units of a height that do not describe the block in the document:
// * percents and the units of the screen or of a container (vh, svh, cqh...).
const LAYOUT_HEIGHT_UNIT = /%|\d(?:[sld]?v(?:h|w|i|b|min|max)|cq(?:h|w|i|b|min|max))\b/;

/**
 * Whether a block is a box of a set size: its height is set by CSS, in its
 * style attribute or by a stylesheet, as for the place of a chart or of a
 * diagram. The author made a box of this size, so it is placed like an
 * image: printed as it is, and reduced as a whole, by a CSS transform, to
 * fit the page. Whatever is drawn in it, even content that goes past its
 * edges, is part of the picture.
 *
 * Only a height that describes the block in the document counts: a length
 * in absolute units (px, cm, mm, in, pt...) or in units of the font (em,
 * rem, lh...). A height that does not:
 * - in percents or in units of the screen or of a container (100%, 100vh):
 *   it makes the block fill a screen or a frame of a page layout, such as
 *   the main area of a site; for a printed document it says nothing;
 * - a keyword (auto, fit-content, min-content...): the height follows the
 *   content.
 * Tables and grids are not counted: they are cut by their own rules.
 *
 * The height in the style attribute is read as it was written. The height
 * set by a stylesheet is read with computedStyleMap(), which tells a set
 * value from "auto" and keeps percents and keywords, but gives a height in
 * units of the screen in pixels: such a height from a stylesheet counts as
 * a box (to do). In a browser without computedStyleMap(), only the style
 * attribute is checked.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function hasSetHeight(element) {
  // * The style attribute keeps the value as it was written. The computed
  // * value from computedStyleMap() keeps percents and keywords, but turns
  // * the units of the screen into pixels.
  const height = element.style?.height
    || ((typeof element.computedStyleMap === 'function' && !this.isNeutral(element))
      ? element.computedStyleMap().get('height')?.toString()
      : '');
  if (!height || !/\d/.test(height) || LAYOUT_HEIGHT_UNIT.test(height)) {
    return false;
  }
  const style = this._DOM.getComputedStyle(element);
  return !this.isTableNode(element, style) && !this.isTableLikeNode(element, style)
    && style.display !== 'grid' && style.display !== 'inline-grid';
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
    this._DOM.wrap(svg, wrapper);
    wrappers.push(wrapper);
  });
  return wrappers;
}

/**
 * Wraps each MathML formula on its own line (math with a block display)
 * in a neutral block that is not cut. A MathML element, like an SVG one,
 * has no layout offsets, so the layout measures the wrapper. The wrapper
 * holds a formula, which is text, so it is placed whole by the rules for
 * text (see isWholeTextBlock). A formula inside a line of text is part of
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
    const display = this._DOM.getComputedStyle(math).display;
    if (display === 'none' || display.startsWith('inline')) return;
    const wrapper = this.createNeutral();
    wrapper.style.display = 'block';
    this.markNoBreak(wrapper);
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
 * (see isNotBreakable), and a formula on its own line is placed whole by
 * the rules for text (see isWholeTextBlock), so that it stays readable.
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
