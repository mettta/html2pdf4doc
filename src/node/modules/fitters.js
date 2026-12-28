// 🪚 fitters

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('fitters');

/**
 * Scales an element to fit within given vertical and horizontal space.
 * Maintains aspect ratio. Sets fixed pixel dimensions (CSS + SVG).
 *
 * @this {Node}
 */
export function fitElementWithinBoundaries({ element, height, width, vspace, hspace }) {

  const hRatio = vspace / height;
  const wRatio = hspace / width;

  const ratio = hRatio < wRatio ? hRatio : wRatio;

  const newHeight = Math.trunc(height * ratio);
  const newWidth = Math.trunc(width * ratio);

  this._DOM.setStyles(element, {
    height: newHeight + 'px',
    width: newWidth + 'px',

    // todo
    // margin: '0 auto',
  });

  // In SVG width and height of <rect> elements are attributes and not CSS properties
  this._DOM.setAttribute(element, "height", `${newHeight}px`);
  this._DOM.setAttribute(element, "width", `${newWidth}px`);
}

/**
 * Scales element visually to fit target height using transform: scale.
 * Since this doesn't reduce layout height, wraps element in a fixed-height block
 * to constrain flow. Returns that block, or null if nothing was reduced.
 *
 * The wrapper is an inline-block, as the wrapper of an oversized front page
 * is (see createFrontpage in paper.js). A transform changes only the
 * drawing: in the layout the element keeps its full height, which goes below
 * the wrapper. When Chrome prints a block, it splits that full height at the
 * page end and draws the part below it on the next page. Chrome does not
 * split the content of an inline-block, so the scaled element prints whole.
 * Nothing is clipped: content that goes past the edges of the element is
 * drawn as the browser draws it.
 * The element sits in the line of the inline-block, where its margins
 * would not collapse with the margins around it: the spaces above and below
 * the element are kept by the wrapper instead (see wrapReducedElement).
 * The wrapper is as wide as the parent of the element, so the element keeps
 * its place across the line, and it is scaled from the point that keeps its
 * alignment there (see getHorizontalAlignment): an image in the center of
 * the line stays in the center.
 *
 * If the wrapper still takes more height than it was given, the element
 * cannot be placed, and it is replaced with a note (see
 * replaceUnreducedElement).
 *
 * @this {Node}
 */
export function fitElementWithinHeight(element, targetHeight) {
  // `transform: scale` does not affect the element’s box model or its parent’s layout
  //  because scaling is a visual transformation only, not part of normal document flow.
  // `transform: scale` visually changes the size of an element, but its actual size in the layout
  //  stays the same — so the parent doesn’t shrink or grow based on the scaled size.
  const actualHeight = this._DOM.getElementOffsetHeight(element);

  if (actualHeight <= targetHeight) return null;

  const scale = targetHeight / actualHeight;

  const scaler = this.wrapReducedElement(element, { scale, height: targetHeight });
  this.replaceUnreducedElement({ element, place: scaler, height: targetHeight });

  _isDebug(this) && console.warn(
    `%c Scaled element to fit target height: ${targetHeight}px`,
    'color:orange; font-weight:bold;',
    `scale: ${scale}`,
    element
  );
  return scaler;
}

/**
 * Reduces an element in the drawing with transform: scale, or with zoom
 * where a transform does not apply (see setReductionScale), and puts it in
 * a wrapper of its reduced height, which holds its place in the layout.
 * Returns the wrapper. All the code that reduces an element in a wrapper
 * uses it: fitElementWithinHeight, fitElementWithinHeightExactly, and the
 * placement of a block in the main flow (_placeWholeBlock in pages.js).
 *
 * A transform changes only the drawing, so the wrapper is what the layout
 * sees: an inline-block of the reduced height, as wide as the parent of
 * the element (see fitElementWithinHeight for why an inline-block). The
 * element is scaled from its top, and from the point across its width that
 * keeps its alignment in its parent (see getHorizontalAlignment).
 * Around the wrapper, the layout must stay as it was around the element:
 * the content before it and after it is placed by the same spaces, and only
 * the height of the element changes. The margins of the element would stay
 * inside the wrapper, where they do not collapse with the margins around
 * the wrapper, so they are moved to the wrapper (see
 * keepSpaceAboveReducedElement and keepSpaceBelowReducedElement). The
 * spaces are measured before the element is changed.
 *
 * @this {Node}
 * @param {Element} element - the element to reduce, not wrapped yet
 * @param {{ scale: number, height: number }} options - the scale of the
 *   element, and the height of the wrapper
 * @returns {HTMLElement} the wrapper
 */
export function wrapReducedElement(element, { scale, height }) {
  const topBefore = this._DOM.getElementBCR(element).top;
  const spaceBelow = getSpaceBelow.call(this, element);

  this.setReductionScale(element, scale, `${this.getHorizontalAlignment(element) * 100}% 0`);

  const scaler = this.createNeutral();
  scaler.style.display = 'inline-block';
  scaler.style.verticalAlign = 'top';
  scaler.style.width = '100%';
  scaler.style.height = height + 'px';
  // * The transform reduces the element only in the drawing: in the layout
  // * it keeps its full width, which goes past the wrapper. When it goes
  // * past the printed area, the layout of the content is wider than the
  // * page, and Chrome prints every page of the document smaller. The
  // * wrapper clips that width of the layout. Nothing drawn is lost: the
  // * element is reduced to fit the wrapper (see _fitWideAtomicElements in
  // * pages.js), and only the width is clipped, so a part of the element
  // * that goes below the reduced height is still drawn.
  // TODO(zoom-reduction): with CSS zoom, an element is reduced in the
  // layout too, and needs neither a wrapper nor this clip. Decide when the
  // research on zoom is done (#233): its measurements, offsetHeight and the
  // others, give the size before the reduction. Then change this code to
  // zoom, or say here why the wrapper stays.
  scaler.style.overflowX = 'clip';

  this._DOM.wrap(element, scaler);
  this.keepSpaceAboveReducedElement(element, scaler, topBefore);
  this.keepSpaceBelowReducedElement(element, scaler, spaceBelow);
  return scaler;
}

// LEGACY(reduced-wrapper): not called; replaced by wrapReducedElement.
// fitElementWithinHeight, fitElementWithinHeightExactly and _placeWholeBlock
// in pages.js each built the wrapper this way. The bottom margin of the
// element stayed inside the wrapper, so the space below the element was
// lost: the content after it moved up by that margin more than planned.
function wrapReducedElementLegacy(element, { scale, height }) {
  const topBefore = this._DOM.getElementBCR(element).top;

  element.style.transformOrigin = `${this.getHorizontalAlignment(element) * 100}% 0`;
  element.style.transform = `scale(${scale})`;

  const scaler = this.createNeutral();
  scaler.style.display = 'inline-block';
  scaler.style.verticalAlign = 'top';
  scaler.style.width = '100%';
  scaler.style.height = height + 'px';

  this._DOM.wrap(element, scaler);
  this.keepSpaceAboveReducedElement(element, scaler, topBefore);
  return scaler;
}

/**
 * The space between the bottom of an element and what comes after it, in
 * px: the top of its next sibling, or, for the last child, the place where
 * the next content would start.
 * The place after the last child is found with a test block put after it.
 * The test block establishes its own formatting context (flow-root), so
 * that the margins do not collapse through it, though it is empty: its top
 * is below the bottom margin of the element.
 * A next sibling with no box of its own (display: contents, or not
 * displayed) has no top, and is measured as the last child is.
 *
 * @this {Node}
 * @param {Element} element - the element, or its wrapper
 * @returns {number}
 */
function getSpaceBelow(element) {
  const bottom = this._DOM.getElementBCR(element).bottom;
  const next = this._DOM.getRightNeighbor(element);
  if (next && next.getClientRects().length) {
    return this._DOM.getElementBCR(next).top - bottom;
  }
  const test = this.createNeutralBlock();
  test.style.display = 'flow-root';
  this._DOM.insertAfter(element, test);
  const top = this._DOM.getElementBCR(test).top;
  this._DOM.removeNode(test);
  return top - bottom;
}

/**
 * The space below an element that its parent will hold once the element is
 * reduced (see wrapReducedElement), in px.
 * The bottom margin of a last child usually falls through the bottom of its
 * parent, and takes no room at the end of a page. The wrapper of a reduced
 * element is an inline-block, and its margin does not fall through: the
 * parent grows by it. So the room for the reduced element is smaller by
 * that space.
 * Nothing is held when a sibling follows the element, or when the element
 * stands in the content flow itself.
 *
 * @this {Node}
 * @param {Element} element - the element to reduce, not wrapped yet
 * @returns {number}
 */
export function getSpaceKeptUnderReducedElement(element) {
  const parent = this._DOM.getParentNode(element);
  const next = this._DOM.getRightNeighbor(element);
  if (parent === this._root || this.isNeutral(parent) || next?.getClientRects().length) {
    return 0;
  }
  return Math.max(0, getSpaceBelow.call(this, element));
}

/**
 * Keeps the space below a reduced element as it was before the element
 * was put in its wrapper (see wrapReducedElement).
 * The bottom margin of the element would stay inside the wrapper, below
 * the element, where it takes no room: the wrapper has a set height. Then
 * the content after the wrapper would stand closer to the element than it
 * did, by that margin. The code that plans a reduction expects the content
 * after the element to move up only by the height the element loses (see
 * getSplitPointsPerCells), and the row or the page would end higher than
 * planned.
 * So the element has no bottom margin in the wrapper, and the wrapper gets
 * a bottom margin that puts what follows as far from it as it was from the
 * element. That margin is measured, not taken from the styles: the space
 * below the element was the margins that collapsed there, with the top
 * margin of the next element too, and the margins of an inline-block do not
 * collapse.
 *
 * @this {Node}
 * @param {Element} element - the reduced element, in its wrapper
 * @param {HTMLElement} scaler - the wrapper
 * @param {number} spaceBefore - the space below the element before it was
 *   wrapped (see getSpaceBelow)
 */
export function keepSpaceBelowReducedElement(element, scaler, spaceBefore) {
  this._DOM.setStyles(element, { marginBottom: '0px' });
  const lost = spaceBefore - getSpaceBelow.call(this, scaler);
  if (lost > 0) {
    this._DOM.setStyles(scaler, { marginBottom: lost + 'px' });
  }
}

/**
 * Keeps the space above a reduced element as it was before the element
 * was put in its wrapper (see fitElementWithinHeight).
 * The wrapper is an inline-block of the reduced height, and the element is
 * scaled to that height. The top margin of the element would stay inside
 * the wrapper, above the element, where it does not collapse with the
 * margin of the element before it. Then the element is drawn lower than
 * the wrapper by that margin: past the room it was reduced into, and over
 * the element after the wrapper. The space above it is also larger when
 * the element before it has a bottom margin too.
 * So the element has no top margin in the wrapper, and the wrapper gets a
 * top margin that puts its top where the top of the element was. That
 * margin is measured, not taken from the styles: the space above the
 * element was the margins that collapsed there, by rules that depend on
 * the elements around it, and the bottom margin of the element before it
 * stays above the wrapper.
 *
 * @this {Node}
 * @param {Element} element - the reduced element, in its wrapper
 * @param {HTMLElement} scaler - the wrapper
 * @param {number} topBefore - the top of the element before it was
 *   wrapped, in the coordinates of the viewport
 */
export function keepSpaceAboveReducedElement(element, scaler, topBefore) {
  this._DOM.setStyles(element, { marginTop: '0px' });
  const lost = topBefore - this._DOM.getElementBCR(scaler).top;
  if (lost > 0) {
    this._DOM.setStyles(scaler, { marginTop: lost + 'px' });
  }
}

/**
 * Reduces an element to the given height, as fitElementWithinHeight does,
 * with the height of the element measured exactly.
 *
 * It replaces fitElementWithinHeight in the code that measures exactly
 * (see getHeight). fitElementWithinHeight reads offsetHeight, which is
 * rounded to a whole pixel: an element 300.4px high and a target of 300px
 * look equal, and the element is left 0.4px too high; an element reduced
 * into a window of 291.5px measures 292px afterwards and seems not to fit.
 *
 * The scale is counted from the height of the element without its own
 * transform (see getUntransformedHeight). The new transform replaces the
 * one the element has, so for an element that is already reduced, a scale
 * counted from its reduced height would be wrong.
 *
 * An element that this function has already reduced is reduced again in
 * its wrapper: the scale and the height of the wrapper change. A new
 * wrapper would be put inside the old one, which keeps the old height in
 * the layout, so the row or the page would not get any lower. This happens
 * when a cell is planned again after a reduction, for example when an image
 * reduced while the cut of a row is planned is reduced once more so that
 * the TFOOT fits under the row.
 *
 * @this {Node}
 */
export function fitElementWithinHeightExactly(element, targetHeight) {
  const actualHeight = this.getUntransformedHeight(element);

  if (actualHeight <= targetHeight) return null;

  const scale = targetHeight / actualHeight;

  const place = reducedElementPlaces.get(element);
  if (place && this._DOM.getParentNode(element) === place) {
    if (this.getHeight(place) <= targetHeight) return null;
    this.setReductionScale(element, scale);
    place.style.height = targetHeight + 'px';
    this.replaceUnreducedElement({ element, place, height: targetHeight });
    _isDebug(this) && console.warn(
      `%c Scaled element again to fit target height: ${targetHeight}px`,
      'color:orange; font-weight:bold;',
      `scale: ${scale}`,
      element
    );
    return place;
  }

  const scaler = this.wrapReducedElement(element, { scale, height: targetHeight });
  reducedElementPlaces.set(element, scaler);
  this.replaceUnreducedElement({ element, place: scaler, height: targetHeight });

  _isDebug(this) && console.warn(
    `%c Scaled element to fit target height: ${targetHeight}px`,
    'color:orange; font-weight:bold;',
    `scale: ${scale}`,
    element
  );
  return scaler;
}

// * The wrapper that holds the place of an element in the layout, for each
// * element reduced by fitElementWithinHeightExactly.
const reducedElementPlaces = new WeakMap();

// * For each element reduced with zoom (see setReductionScale): the zoom the
// * document gave it, and the scale of the reduction.
const zoomBases = new WeakMap();
const zoomScales = new WeakMap();

/**
 * Reduces an element by a scale, in the drawing. All the code that
 * reduces an element in a wrapper uses it (see wrapReducedElement).
 *
 * An element is reduced with transform: scale, from the point `origin`
 * (see getHorizontalAlignment). A transform does not apply to every
 * element, so some are reduced with zoom instead (see reducesWithZoom).
 * Zoom reduces the element in the layout too, so it fits its wrapper
 * either way. Its offsetHeight and the other offsets keep the size before
 * the zoom, so the reduced element is measured through its wrapper, and
 * its size before the reduction is found with getReductionZoomScale.
 * A zoom the document gives the element is kept: the new one is
 * multiplied by it. A second reduction of the same element replaces the
 * first one, as a new transform does.
 * TODO(zoom-reduction): this is a temporary way, until the research on
 * zoom for all reductions is done (#233).
 *
 * @this {Node}
 * @param {Element} element
 * @param {number} scale
 * @param {string} [origin] - the transform-origin; kept as it is when not given
 */
export function setReductionScale(element, scale, origin) {
  if (this.reducesWithZoom(element)) {
    if (!zoomBases.has(element)) {
      zoomBases.set(element, parseFloat(this._DOM.getComputedStyle(element).zoom) || 1);
    }
    element.style.zoom = String(zoomBases.get(element) * scale);
    zoomScales.set(element, scale);
    return;
  }
  if (origin !== undefined) {
    element.style.transformOrigin = origin;
  }
  element.style.transform = `scale(${scale})`;
}

/**
 * Whether an element is reduced with zoom, not with a transform (see
 * setReductionScale):
 * - an inline element that is not replaced, such as a custom element,
 *   which is inline by default: a transform does not apply to it, and it
 *   would be drawn at its full size, past its wrapper;
 * - a shadow host: it draws a shadow tree that the library does not see,
 *   and it is reduced with zoom by decision, whatever its display.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
export function reducesWithZoom(element) {
  if (element.shadowRoot) {
    return true;
  }
  return this._DOM.getComputedStyle(element).display === 'inline'
    && !this.isReplacedElement(element);
}

/**
 * The scale of the zoom that setReductionScale gave an element, or 1.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {number}
 */
export function getReductionZoomScale(element) {
  return zoomScales.get(element) || 1;
}

/**
 * Tells where an element stands across the content box of its parent,
 * as a share of the free space: 0 at the left edge, 0.5 in the center,
 * 1 at the right edge.
 *
 * An element scaled from this point of its own width is drawn where the
 * parent would put a smaller element with the same alignment. For an
 * element in the center, the point is the center: the free space grows
 * equally on both sides. An element without free space beside it, such
 * as a block as wide as its parent, gets 0, and is scaled from its left
 * edge, where the lines of text start.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {number}
 */
export function getHorizontalAlignment(element) {
  const parent = this._DOM.getParentNode(element);
  if (!parent || !this._DOM.isElementNode(parent)) return 0;
  const style = this._DOM.getComputedStyle(parent);
  const parentBox = this._DOM.getElementBCR(parent);
  const box = this._DOM.getElementBCR(element);
  const contentLeft = parentBox.left + parent.clientLeft + (parseFloat(style.paddingLeft) || 0);
  const contentWidth = parent.clientWidth
    - (parseFloat(style.paddingLeft) || 0)
    - (parseFloat(style.paddingRight) || 0);
  const freeSpace = contentWidth - box.width;
  if (!(freeSpace > 1)) return 0;
  const leftGap = box.left - contentLeft;
  return Math.min(1, Math.max(0, leftGap / freeSpace));
}

/**
 * Draws the element `reduceBy` pixels lower, scaled from its top left corner.
 *
 * Only the drawing changes: the element keeps its place in the DOM and its box
 * in the layout, so its top edge and its outer margins stay as they were.
 * The freed space at its bottom is left to the caller, which can move
 * the next element up into it. Unlike fitElementWithinHeight, the element
 * is not wrapped, so the margins around it still collapse as before.
 *
 * Returns the scale that was applied, or 1 when nothing changed.
 *
 * @this {Node}
 * @param {Element} element
 * @param {number} reduceBy - pixels to take from the element's drawn height
 * @returns {number}
 */
export function scaleElementDownInPlace(element, reduceBy) {
  const height = this._DOM.getElementBCR(element).height;
  if (!(reduceBy > 0) || !(height > reduceBy)) {
    return 1;
  }
  const scale = (height - reduceBy) / height;

  this._DOM.setStyles(element, {
    'transform-origin': 'top left',
    'transform': `scale(${scale})`,
  });

  _isDebug(this) && console.warn('💢 scaleElementDownInPlace', { element, reduceBy, scale });
  return scale;
}

/**
 * Scales only those cell contents that overflow their per-cell height budget
 * to fit totalRowHeight.
 *
 * Intended to be generic across layouts (tables, grids, etc.). The caller
 * provides the list of cell elements and the total target height for the
 * whole row (or logical line). Each cell’s budget is computed as
 *   target = max(0, totalRowHeight - shellHeight[cellIndex])
 * where shellHeight is the structural contribution of the cell (padding,
 * borders, alignment), measured by the caller. If a cell’s content exceeds
 * its budget, the content is wrapped in a neutral block (if not already)
 * and visually scaled to fit using fitElementWithinHeightExactly.
 *
 * Reuses a neutral wrapper (single neutral child) or wraps all children.
 * Measures exactly (getHeight, or getContentHeightByProbe without shells);
 * scales with fitElementWithinHeightExactly.
 * Returns true if any cell was scaled. Layout‑agnostic (table/grid).
 *
 * @this {Node}
 * @param {Element[]} list of cell elements (e.g., TDs or grid cells)
 * @param {number} totalRowHeight - total allowed height for the row/line
 * @param {number[]} [shellsOpt] - per-cell shell heights; if absent, treated as zeros
 * @returns {boolean} whether any cell was scaled
 */
export function scaleCellsToHeight(cells, totalRowHeight, shellsOpt) {
  const shells = Array.isArray(shellsOpt) ? shellsOpt : new Array(cells.length).fill(0);
  let scaled = false;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const shellH = shells[i] || 0;
    const target = Math.max(0, totalRowHeight - shellH);
    if (target <= 0) continue;

    const onlyOneElementChild = this._DOM.getChildren(cell).length === 1;
    const firstChildEl = this._DOM.getFirstElementChild(cell);

    let contentWrapper = null;
    let contentH;

    if (onlyOneElementChild && firstChildEl && this.isNeutral(firstChildEl)) {
      contentWrapper = firstChildEl;
      // See the note on flow-root below: measure with the margins inside.
      if (contentWrapper.style.display === 'block') {
        contentWrapper.style.display = 'flow-root';
      }
      // * The heights are exact (see getHeight): the target comes from windows
      // * measured exactly, and a rounded height would seem larger or smaller.
      contentH = this.getHeight(contentWrapper) || 0;
    } else if (shellsOpt) {
      // When caller provides shell heights (grid path), infer content height from
      // the current box instead of probing cloned nodes: offsetHeight already
      // includes padding/borders and stays valid during pagination clones.
      // * The shell of a grid cell includes its margins (see
      // * _computeGridCellShellHeights in grid.js), and the box of the cell
      // * does not, so the margins are added to the box here. Without them,
      // * the content would seem lower than it is by the margins, and a cell
      // * whose content is too tall by less than its margins would not be
      // * reduced: the part of the grid would go past the bottom of the page.
      // * The margins of a table cell do not apply, though the styles give
      // * them, and the shells of a table row hold none.
      const cellOuterHeight = (this.getHeight(cell) || 0) + getCellMargins.call(this, cell);
      contentH = Math.max(0, cellOuterHeight - shellH);
    } else {
      contentH = this.getContentHeightByProbe(cell);
    }

    if (contentH > target) {
      if (!contentWrapper) {
        // Wrap dynamic content once and remeasure via offsetHeight so repeated
        // scaling avoids offsetParent churn.
        contentWrapper = this.wrapNodeChildrenWithNeutralBlock(cell);
      }
      // The margins of the content must stay inside the wrapper.
      // A plain block lets the top margin of its first child and the bottom
      // margin of its last child pass through it, so its height would miss them:
      // a paragraph with a bottom margin measures 8px less in the wrapper
      // than in the cell. Then the wrapper may look small enough already,
      // no scaling happens, and the cell still does not fit.
      // flow-root keeps the margins inside. The cell is a table cell or a
      // grid item, which keeps the margins inside the cell anyway,
      // so the layout of the cell does not change.
      if (contentWrapper.style.display === 'block') {
        contentWrapper.style.display = 'flow-root';
      }
      contentH = this.getHeight(contentWrapper) || contentH;
      if (contentH > target) {
        this.fitElementWithinHeightExactly(contentWrapper, target);
        scaled = true;
        _isDebug(this) && console.warn('💢 scaleCellsToHeight: resized cell content', { cell, target });
      }
    }
  }

  return scaled;
}

// * The vertical margins of a cell that take room in its row: those of
// * a grid item; a table cell has none (see scaleCellsToHeight). Only
// * positive margins count, as in the shells of grid cells.
function getCellMargins(cell) {
  const style = this._DOM.getComputedStyle(cell);
  if (style.display === 'table-cell') return 0;
  return Math.max(0, parseFloat(style.marginTop) || 0) + Math.max(0, parseFloat(style.marginBottom) || 0);
}

/**
 * Fixes the width of `clone` to the width of `node`, or to `locked` when
 * the caller has measured it already (see getLockedWidth).
 *
 * @this {Node}
 */
export function copyNodeWidth(clone, node, locked = this.getLockedWidth(node)) {
  const { width, borderBox } = locked;
  if (borderBox) {
    this._DOM.setStyles(clone, { 'box-sizing': 'border-box' });
  }
  this._DOM.setStyles(clone, {
    'width': `${width}px`,
    // * if in COLGROUP/COL were set 'width',
    // * it defines a minimum width for the columns within the column group,
    // * as if min-width were set.
    // * And this COLGROUP/COL rule has precedence in CSS rules,
    // * so just 'width' in TD won't be able to override the one set in COL.
    'min-width': `${width}px`,
  });
}

/**
 * The value of the CSS width that keeps a node as wide as it is now:
 * { width, borderBox }, where borderBox says that the width is to be
 * written with "box-sizing: border-box".
 *
 * The width is exact, with its fraction of a pixel. offsetWidth is rounded
 * to whole pixels, and a cell fixed a little narrower than its text wraps
 * the text to a new line, so the cell and the row become taller.
 * The width is read from getBoundingClientRect, which costs the same as
 * offsetWidth. It includes transforms, so it is read before any scaling.
 *
 * getBoundingClientRect gives the width with the paddings and the borders.
 * The CSS width means that only for "box-sizing: border-box"; for the usual
 * "content-box" they are taken out. The box-sizing of the node is kept as
 * it is: it also says what the height of the node means, and a node with
 * a set height and paddings would change its height in the middle of the
 * layout.
 *
 * A cell of a table with collapsed borders is the exception. There the
 * border between two cells is shared, and the styles give the whole border,
 * not the part of it that belongs to the cell, so the width of the content
 * cannot be found from them. Such a cell gets "box-sizing: border-box",
 * and the browser counts the borders itself.
 *
 * @this {Node}
 * @param {Element} node
 * @returns {{ width: number, borderBox: boolean }}
 */
export function getLockedWidth(node) {
  const width = this._DOM.getElementBCR(node).width;
  const style = this._DOM.getComputedStyle(node);
  if (style.display === 'table-cell' && style.borderCollapse === 'collapse') {
    return { width, borderBox: true };
  }
  if (style.boxSizing === 'border-box') {
    return { width, borderBox: false };
  }
  const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']
    .reduce((sum, property) => sum + (parseFloat(style[property]) || 0), 0);
  return { width: Math.max(0, width - sides), borderBox: false };
}

/**
 * Fixes the widths of the given nodes as they are now.
 *
 * A node is fixed only once. The same table is prepared again for each
 * part that is cut from it, and by then a block in it may be scaled.
 * A scaled block is narrower on screen, and its measured width would make
 * it narrower in the layout too, so the text in it would wrap.
 * The first width, taken before any scaling, is kept.
 *
 * All widths are read first, and then all are written. Each written width
 * changes the layout, so a width read after it would come from a new layout
 * (and the browser would have to compute it again for each node).
 *
 * @this {Node}
 */
export function lockNodesWidths(nodes) {
  if (!Array.isArray(nodes)) return;
  const unlocked = nodes.filter(node => node && !this.isWidthLocked(node));
  const widths = unlocked.map(node => this.getLockedWidth(node));
  unlocked.forEach((node, index) => {
    this.copyNodeWidth(node, node, widths[index]);
    this.markWidthLocked(node);
  });
}

/**
 * Fixes the widths of a table and of all cells in it, so that the parts made
 * by cutting it keep the same columns. The cells of nested tables are fixed
 * too, so that their parts also keep their columns if they are cut.
 *
 * @this {Node}
 */
export function lockTableWidths(table) {
  this.lockNodesWidths([table, ...this._DOM.getAll('td', table)]);
}

/**
 * Estimate extra empty space (px) under an inline <img> caused by baseline alignment.
 * Fast path: uses only computed font-size & line-height; no canvas, no layout reads.
 *
 * Formula:
 *          gap ≈ halfLeading + descentRatio * fontSize
 * where halfLeading = max(0, (lineHeight - fontSize)/2)
 *
 * * Usage:
 *  const px = estimateInlineImgGapBelow(parentElement);
 *  or with a safer upper bound for unknown fonts:
 *  const pxSafe = estimateInlineImgGapBelow(parentElement, { descentRatio: 0.26, safety: 1.05 });
 *
 * @this {Node}
 *
 * @param {Element} parentEl - inline formatting context parent of the image
 * @param {Object} [opt]
 * @param {number} [opt.descentRatio=0.22]
 *   Heuristic fraction of font-size that approximates font descent.
 *   - Typical western/Latin fonts have descent ≈ 18–28% of em.
 *   - 0.22 is a pragmatic middle; adjust per your font stack if needed.
 * @param {number} [opt.normalLH=1.2]
 *   Fallback multiplier for CSS `line-height: normal` (UA default is ~1.2).
 * @param {number} [opt.safety=1.0]
 *   Extra safety factor (>1 inflates estimate). Example: 1.05 adds ~5% headroom.
 * @returns {number} Integer pixels, rounded up.
 */
export function estimateInlineImgGapBelow(parentEl, opt = {}) {
  const { descentRatio = 0.22, normalLH = 1.2, safety = 1.0 } = opt;

  const cs = getComputedStyle(parentEl);
  const fs = parseFloat(cs.fontSize) || 0;

  // Resolve line-height: 'normal' -> normalLH * font-size
  let lh;
  if (cs.lineHeight === 'normal' || !cs.lineHeight) {
    lh = normalLH * fs;
  } else {
    // Handles unitless and px values uniformly
    const n = parseFloat(cs.lineHeight);
    lh = Number.isFinite(n) ? n : normalLH * fs;
  }

  // Lower half of leading (empty space added above & below the em box).
  const halfLeading = Math.max(0, (lh - fs) / 2);

  // Descent approximation: fraction of em (font-size).
  // Rationale:
  //   - Fonts vary; 0.18–0.28 is common for Latin scripts.
  //   - Choose 0.22 as default; bump to 0.24–0.26 if you use fonts with larger descents.
  const descent = descentRatio * fs;

  // Estimated gap under baseline-aligned inline image
  const raw = (halfLeading + descent) * safety;

  // Return integer px, rounded up (conservative).
  return Math.ceil(raw);
}

/**
 * The space below a media element that belongs to the same block and must
 * stay on the same page with it.
 *
 * An inline image stands on the baseline of its line, so its line ends a few
 * pixels below it, where the descenders of letters would be. A wrapper of the
 * media may add its own padding and border below it. A block image has no
 * such gap.
 *
 * The gap is measured when it can be: when the element that wraps the media
 * (the current element of the layout) is a block, its bottom is below the
 * media by exactly this space, because a block contains the whole line.
 * An inline wrapper does not: its box ends where the letters end, above the
 * bottom of the line. So for an inline wrapper, or when the media is itself
 * the current element, an inline baseline-aligned media gets the estimate by
 * the font (estimateInlineImgGapBelow). The estimate is a pixel or two larger
 * than the real gap, which is the safe side.
 *
 * The gap is often a fraction of a pixel (for example 7.6px), and the layout
 * positions (offsetTop, offsetHeight) are whole pixels. The difference of
 * two rounded edges can be a pixel short and let the page overflow, so the
 * gap is measured with exact boxes and rounded up.
 *
 * @this {Node}
 *
 * @param {Object} params
 * @param {Element} params.media - the image or other replaced element
 * @param {Element} params.element - the element that wraps it, or the media itself
 * @param {Element} params.lineParent - the element whose font sets the line of an inline media
 * @returns {number} px
 */
export function getMediaGapBelow({ media, element, lineParent }) {
  if (element !== media) {
    const display = this._DOM.getComputedStyle(element)?.display || '';
    const isBlockWrapper = !display.startsWith('inline') && display !== 'contents';
    if (isBlockWrapper) {
      const gap = this._DOM.getElementBCR(element).bottom - this._DOM.getElementBCR(media).bottom;
      return Math.max(0, Math.ceil(gap));
    }
  }
  // * A media in a flex or grid container gets display: block in its
  // * computed style, so this check also covers those layouts.
  const style = this._DOM.getComputedStyle(media);
  const isInline = style?.display?.startsWith('inline');
  const isOnBaseline = style?.verticalAlign === 'baseline';
  if (!isInline || !isOnBaseline || !lineParent) {
    return 0;
  }
  return this.estimateInlineImgGapBelow(lineParent);
}
