// 📥 getters

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('getters');

/**
 * Returns element's top position measured in page-candidate context.
 * Used when evaluating elements as potential page starts.
 *
 * Previously, we used getTopWithMargin().
 * Top margin is excluded since it's reset on new pages now.
 *
 * @this {Node}
 */
export function getTopForPageStartCandidate(element, root) {
  const info = this.getPageStartTopInfo(element, root);
  return info?.top;
}

/**
 * Returns the top position for a page-start candidate and, when applicable,
 * the anchor element used for that measurement.
 *
 * @this {Node}
 */
export function getPageStartTopInfo(element, root) {
  if (!element) {
    return;
  }

  // * A page that starts at a break starts, for its room, with the content
  // * after the break: the margin there is removed, as at any cut.
  const afterBreak = this.getElementAfterPageBreak(element);
  if (afterBreak) {
    return this.getPageStartTopInfo(afterBreak, root);
  }

  const style = this._DOM.getComputedStyle(element);
  const isContentsWrapper = style?.display === 'contents';
  const isInlineWrapper = !isContentsWrapper && this.isInline(element, style);

  if (isContentsWrapper || isInlineWrapper) {
    // Inline/contents wrappers can be baseline-aligned, so their top may be below
    // the actual visual start of a media/child box. Anchor pageTop to the first
    // real child box (or replaced element) to avoid page starts drifting downward.
    // * An SVG element has no layout offsets: it is measured through its
    // * wrapper (see getMediaBox).
    const replaced = this.resolveReplacedElement?.(element, { prefer: 'first' });
    let anchor = replaced && this.getMediaBox(replaced);
    if (!anchor) {
      const flowChildren = this.getFlowChildren?.(element) || [];
      // * An SVG without a wrapper, such as the drawing of a formula,
      // * cannot be measured: the wrapper itself is measured then.
      if (flowChildren.length === 1 && !this.isSVG(flowChildren[0])) {
        anchor = flowChildren[0];
      }
    }
    if (anchor && anchor !== element) {
      const anchorTop = this.getTop(anchor, root);
      const wrapperTop = this.getTop(element, root);
      if (anchorTop !== undefined && wrapperTop !== undefined) {
        // Pick the earliest visual edge so wrapper padding/margins don't shift
        // the page start below the actual top of the group.
        return { top: Math.min(anchorTop, wrapperTop), anchor };
      }
      if (anchorTop !== undefined) {
        return { top: anchorTop, anchor };
      }
    }
  }

  const top = this.getTop(element, root);
  return { top, anchor: null };
}

/**
 * Returns offsetTop of element relative to root, normalized by root's padding-top.
 *
 * In layouts like TD, the available height is usually precomputed excluding padding-top.
 * But element.offsetTop starts after padding-top — leading to double-counting it.
 *
 * This function compensates by subtracting padding-top, so positioning aligns
 * with the precomputed height budget.
 *
 * @this {Node}
 */
export function getNormalizedTop(element, root, rootComputedStyle) {
  const _rootComputedStyle = rootComputedStyle ? rootComputedStyle : this._DOM.getComputedStyle(root);
  const rootPaddingTop = parseFloat(_rootComputedStyle.paddingTop) || 0;
  return this.getTop(element, root) - rootPaddingTop;
}

/**
 * Returns offsetBottom (with margins) of element relative to root,normalized by root's padding-top.
 *
 * In layouts like TD, the available height is usually precomputed excluding padding-top.
 * But element.offsetTop starts after padding-top — leading to double-counting it.
 *
 * This function compensates by subtracting padding-top, so positioning aligns
 * with the precomputed height budget.
 *
 * @this {Node}
 */
// LEGACY(row-geometry): not called. The slicer counts the positions from the
// top of the content of the cell (see getContentTop), not from its padding.
export function getNormalizedBottomWithMargin(element, root, rootComputedStyle) {
  const _rootComputedStyle = rootComputedStyle ? rootComputedStyle : this._DOM.getComputedStyle(root);
  const rootPaddingTop = parseFloat(_rootComputedStyle.paddingTop) || 0;
  return this.getBottomWithMargin(element, root) - rootPaddingTop;
}

/**
 * Measures the distance from the top of `root` to the top of `element`,
 * exactly, in fractions of a pixel.
 *
 * The layout compares these positions with the bottom of the page, and a
 * page may hold a hundred lines whose height is a fraction of a pixel, such
 * as 19.6px. Positions rounded to whole pixels drift away from the drawn
 * ones by up to about a pixel and a half, and a line that seems to fit
 * goes past the bottom of the page. So the position is taken from
 * getBoundingClientRect of the element and of the root: both are counted
 * from the same place on the screen, so the scrolling of the page does not
 * matter. It costs about as much as adding up offsetTop along the chain of
 * offset parents, which rounds each step (see getTopByOffsets).
 * The box includes the CSS transforms: inside an element that is reduced
 * with a transform, the position is the reduced one, as it is printed.
 *
 * - `element` must be contained in `root`.
 * - An element that is not laid out in the flow (display: none, detached,
 *   fixed-positioned) has no offsetParent, and the function returns
 *   `undefined` for it. An SVG element has no offsetParent at all, so its
 *   nearest HTML ancestor is asked instead; the SVG itself is measured.
 * - `root` is required: a box on the screen without a root to count from
 *   moves with the scrolling of the page and means nothing to the layout.
 *   For the offset of an element from its offset parent, read offsetTop.
 *
 * @this {Node}
 */
export function getTop(element, root) {
  if (!element) {
    _isDebug(this) && console.warn(
      '[getTop] element must be provided, but was received:', element,
      '\nThe function returned:', undefined
    );
    return
  }

  if (!(root instanceof HTMLElement)) {
    this.strictAssert(0, '[getTop] root must be HTMLElement, but was received:', root, '\nThe function returned:', undefined);
    return;
  }

  if (!(element instanceof Element)) {
    this.strictAssert(0, '[getTop] element must be an Element, but was received:', element, '\nThe function returned:', undefined);
    return
  }

  if (!root.contains(element)) {
    this.strictAssert(0, '[getTop] the provided root does not contain the element.',
      { element, root },
      '\nThe function returned:', undefined);
    return;
  }

  let htmlBox = element;
  while (htmlBox && !(htmlBox instanceof HTMLElement)) {
    htmlBox = htmlBox.parentElement;
  }
  if (htmlBox !== root && !this._DOM.getElementOffsetParent(htmlBox)) {
    _isDebug(this) && console.warn(
      'Element has no offset parent: it is not laid out in the flow. \nThe function returned:', undefined,
      { element, root }
    );
    return
  }

  return this._DOM.getElementBCR(element).top - this._DOM.getElementBCR(root).top;
}

// LEGACY(exact-positions): not called. getTop measures exactly with
// getBoundingClientRect. This is the older way, kept for reference: it adds
// up offsetTop along the chain of offset parents, and offsetTop is rounded
// to a whole pixel at each step.
/**
 * Measures `element`’s vertical offset relative to `root` by walking the native
 * `offsetParent` chain:
 * - `element` must be contained in `root`; otherwise the traversal aborts.
 * - Both arguments must be HTMLElements with standard offset behavior.
 * - The algorithm accumulates `offsetTop` while recursing through `offsetParent`
 *   until it hits either `root` itself or the first shared `offsetParent`.
 * - When the shared parent is `document.body`, the result is still computed but
 *   a warning is emitted (missing positioned ancestors).
 * - Encountering a node without `offsetParent` (hidden/fixed/detached) logs the
 *   traversal stack and returns `undefined`.
 *
 * Returned value = (sum of `element` offsets) − (root’s offset relative to the
 * shared ancestor), matching the semantics of `offsetTop` but scoped to `root`.
 *
 * ***
 * Note on “bad” nodes:
 * `offsetParent` becomes `null` if the element is hidden (`display:none`),
 * detached, fixed-positioned, or otherwise outside the normal layout.
 * Such nodes break the offset chain;
 * either skip them or fix their DOM state before calling this function.
 *
 * @this {Node}
 */
export function getTopByOffsets(element, root = null, topAcc = 0, paramSnapshot = null, traversalStack = [], rootContext = null) {
  if (!element) {
    _isDebug(this) && console.warn(
      '[getTop] element must be provided, but was received:', element,
      '\nThe function returned:', undefined
    );
    return
  }

  if (!(element instanceof HTMLElement)) {
    this.strictAssert(0, '[getTop] element must be HTMLElement, but was received:', element, '\nThe function returned:', undefined);
    return
  }

  if (root === null) {
    return this._DOM.getElementOffsetTop(element)
  }

  if (!(root instanceof HTMLElement)) {
    this.strictAssert(0, '[getTop] root must be HTMLElement, but was received:', root, '\nThe function returned:', undefined);
    return;
  }

  paramSnapshot = paramSnapshot || { element, root };

  // On the very first call ensure the target element belongs to the provided root;
  // otherwise we can't build a meaningful offset chain between them.
  if (topAcc === 0 && !root.contains(element)) {
    this.strictAssert(0, '[getTop] the provided root does not contain the element.',
      { element, root, paramSnapshot },
      '\nThe function returned:', undefined);
    return;
  }

  // Cache shared data about the root we are measuring against:
  // 1) which offsetParent acts as the common reference frame
  // 2) how far the root itself is from that reference frame.
  rootContext = rootContext || _initRootContext.call(this, root, paramSnapshot);
  if (!rootContext) {
    _isDebug(this) && console.warn(
      'Root has no a usable offset reference; nothing else to measure against. \nThe function returned:', undefined,
      { element, paramSnapshot, offsetParent, traversal: nextTraversalStack }
    );
    return;
  }

  // If during recursion we bubbled up to the requested root, we have accumulated
  // the full distance and can exit immediately.
  if (element === root) {
    return topAcc;
  }

  const nextTraversalStack = [...traversalStack, element];
  const offsetParent = this._DOM.getElementOffsetParent(element);

  if (!offsetParent) {
    _isDebug(this) && console.warn(
      'Element has no offset parent; offset chain is broken. \nThe function returned:', undefined,
      { element, paramSnapshot, offsetParent, traversal: nextTraversalStack }
    );
    return
  }

  const currTop = this._DOM.getElementOffsetTop(element);

  if (offsetParent === root) {
    return (currTop + topAcc);
  }

  // If we have reached the same offsetParent the root uses,
  // compare the distance of the element to the distance of the root.
  if (offsetParent === rootContext.sharedOffsetParent) {
    if (rootContext.sharedOffsetParentIsBody && !rootContext.warnedAboutBody) {
      rootContext.warnedAboutBody = true;
      _isDebug(this) && console.warn(
        'getTop(): reached document.body while measuring offsets. Layout likely lacks positioned ancestors.',
        { element, root, paramSnapshot }
      );
    }
    return (currTop + topAcc) - rootContext.rootOffsetFromSharedParent;
  }

  return this.getTopByOffsets(offsetParent, root, topAcc + currTop, paramSnapshot, nextTraversalStack, rootContext);
}

// LEGACY(exact-positions): used only by getTopByOffsets.
function _initRootContext(root, paramSnapshot) {
  const sharedOffsetParent = this._DOM.getElementOffsetParent(root);

  if (!sharedOffsetParent) {
    _isDebug(this) && console.warn(
      '[getTop*]: root has no offset parent; cannot build relative offsets.',
      { root, paramSnapshot }
    );
    return null;
  }

  const rootOffsetFromSharedParent = this._DOM.getElementOffsetTop(root);
  if (typeof rootOffsetFromSharedParent !== 'number') {
    _isDebug(this) && console.warn(
      '[getTop*]: root offsetTop is not a number.',
      { root, sharedOffsetParent, paramSnapshot }
    );
    return null;
  }

  return {
    sharedOffsetParent,
    rootOffsetFromSharedParent,
    sharedOffsetParentIsBody: sharedOffsetParent === root.ownerDocument?.body,
    warnedAboutBody: false
  };
}

/**
 * @this {Node}
 */
export function getBottom(element, root) {
  if (!element) {
    _isDebug(this) && console.warn(
      '[getBottom] element must be provided, but was received:', element,
      '\nThe function returned:', undefined
    );
    return
  }

  // * The root is checked by getTop, which is required (see getTop).
  // * The height is exact too, from the same box (see getTop).
  const top = this.getTop(element, root);
  return top === undefined ? undefined : top + this._DOM.getElementBCR(element).height;
}

/**
 * Measures the height of an element exactly, in fractions of a pixel.
 *
 * It replaces offsetHeight where a height is compared with positions or
 * windows that are measured exactly (see getTop). offsetHeight is rounded
 * to the nearest whole pixel, so such a height may seem up to half a pixel
 * larger or smaller than it is: a block reduced to fit a window exactly
 * would seem not to fit, and a block a little too tall would seem to fit.
 * The height is taken from the same box as getTop and getBottom, so the top
 * and the height of an element add up to its bottom.
 *
 * The box includes the CSS transforms, as getTop does: the height of an
 * element reduced with a transform, or inside one, is the reduced one, as
 * it is printed. To reduce an element that already has a transform, its
 * height without that transform is needed (see fitElementWithinHeightExactly).
 *
 * An element that is not laid out (display: none, detached) gives 0, as
 * offsetHeight does. Without an element, the result is undefined, as for
 * offsetHeight read through the DOM facade.
 *
 * @this {Node}
 */
export function getHeight(element) {
  if (!element) return;
  return this._DOM.getElementBCR(element).height;
}

/**
 * Measures the height of an element exactly, as getHeight does, but
 * without the transform of the element itself: the height it has in the
 * layout, before it is reduced.
 *
 * An element is reduced with a transform (see fitElementWithinHeightExactly),
 * and a new transform replaces the old one. So the scale for an element
 * that is already reduced must be counted from this height, not from the
 * reduced one. The height of the box is divided by the vertical scale of
 * the transform. The transforms of the ancestors stay in it, as in getTop,
 * so the height is in the same units as the positions and windows it is
 * compared with.
 *
 * @this {Node}
 */
export function getUntransformedHeight(element) {
  // * An element reduced with zoom is measured smaller by that zoom (see
  // * setReductionScale in fitters.js).
  const height = this.getHeight(element) / this.getReductionZoomScale(element);
  if (!height) return height;
  const transform = this._DOM.getComputedStyle(element).transform;
  if (!transform || transform === 'none') return height;
  const scaleY = new DOMMatrixReadOnly(transform).d;
  return scaleY > 0 ? height / scaleY : height;
}

// LEGACY(bottom-with-margin): not called by the layout (only by
// getNormalizedBottomWithMargin, which is LEGACY too). The slicer uses
// getBottomWithCollapsedMargin, and getLineBottom for inline-level elements.
// Its fallback added the bottom margin of an inline element, which takes no
// room in the layout, and cut its fraction off (parseInt).
/**
 * @this {Node}
 */
export function getBottomWithMargin(element, root) {
  // TODO : performance
  // ? However, the performance compared to getBottom() decreases:
  // ? 0.001 to 0.3 ms per such operation.

  // * Because of the possible bottom margin
  // * of the parent element or nested last children,
  // * the exact check will be through the creation of the test element.
  // * (The bottom margin pushes the test DIV below the margin).

  // * However, not all structures give the correct result. For example,
  // * flex or others with vertical rhythm abnormalities.
  // * Therefore, we implement an additional check.

  if (!element) {
    return
  }

  const _elementBottom = this.getBottom(element, root);
  let result;

  const test = this.createNeutralBlock();
  this._DOM.insertAfter(element, test);
  const testTop = this.getTop(test, root);
  this._DOM.removeNode(test);

  // * In case of normal vertical rhythm, the position of the test element
  // * inserted after the current one can only be greater than or equal
  // * to _elementBottom:

  const isTestResultValid = testTop >= _elementBottom;

  if (isTestResultValid) {
    result = testTop;
  } else {
    // * Otherwise, we'll have to use a less accurate but stable method.
    const bottomMargin = parseInt(this._DOM.getComputedStyle(element).marginBottom);
    result = _elementBottom + bottomMargin;
  }
  return result;
}

/**
 * The bottom of an element with its bottom margin, in the coordinates of
 * root: where the content after the element starts. It replaces
 * getBottomWithMargin in the slicer, for block-level elements.
 *
 * The bottom margin of an element may collapse with the bottom margins of
 * its last children, which then go out of it: the element takes the larger
 * of them (and the smallest negative one). A last child goes out of its
 * parent exactly when its bottom is the bottom of its parent, with no
 * padding or border between them, so the chain is found by the geometry
 * (see getBottomCollapseChain), and the margins are read from the styles.
 *
 * getBottomWithMargin puts a test element after the element and reads its
 * position. That is a change of the document: the next measurement makes
 * the browser lay out the document again, twice for each element, and in
 * a long table each layout costs as much as the whole table. The test
 * element may also change the element itself: a style such as
 * ul:last-child { margin-bottom: 0 } stops matching when the element is no
 * longer the last child, and the margin it had for the test is not the
 * margin it has in the document.
 *
 * An inline-level element ends where its line ends, and an element with no
 * box of its own (display: contents) has no bottom: for them the test
 * element is still used (see getLineBottom).
 *
 * @this {Node}
 */
export function getBottomWithCollapsedMargin(element, root) {
  if (!element) {
    return
  }
  const bottom = this.getBottom(element, root);
  const display = this._DOM.getComputedStyle(element).display;
  const isBlockLevel = !display.startsWith('inline') && display !== 'contents';
  if (!isBlockLevel || !Number.isFinite(bottom)) {
    return this.getLineBottom(element, root, bottom);
  }
  const margins = [element, ...this.getBottomCollapseChain(element, root)]
    .map(el => parseFloat(this._DOM.getComputedStyle(el).marginBottom) || 0);
  return bottom + Math.max(0, ...margins) + Math.min(0, ...margins);
}

/**
 * Where the content after an inline-level element starts, in the
 * coordinates of root: the bottom of its line. An element with no box of
 * its own (display: contents) is measured the same way.
 *
 * The bottom margin of an inline element takes no room in the layout, so it
 * is not added. The margin of an inline-block is in its line already. The
 * line is found with a test element put after the element (a block, which
 * starts below the line). The box of the element may go below its line, as
 * with a bottom padding or border of an inline element: then the bottom of
 * the box is taken, since a part that holds the element must hold its box.
 *
 * It replaces the fallback of getBottomWithMargin for these elements.
 *
 * @this {Node}
 * @param {HTMLElement} element
 * @param {HTMLElement} root
 * @param {number} [bottom] - the bottom of the box of the element, when the
 *   caller has measured it
 */
export function getLineBottom(element, root, bottom = this.getBottom(element, root)) {
  if (!element) {
    return
  }
  const test = this.createNeutralBlock();
  this._DOM.insertAfter(element, test);
  const lineBottom = this.getTop(test, root);
  this._DOM.removeNode(test);
  return Number.isFinite(bottom) ? Math.max(lineBottom, bottom) : lineBottom;
}

/**
 * @this {Node}
 */
export function getHeightWithMargin(element) {
  const topMargin = parseInt(this._DOM.getComputedStyle(element).marginTop);
  const bottomMargin = parseInt(this._DOM.getComputedStyle(element).marginBottom);
  const height = this._DOM.getElementOffsetHeight(element);
  return height + topMargin + bottomMargin;
}

/**
 * @this {Node}
 */
export function getTopWithMargin(element, root) {
  // TODO : performance
  const topMargin = parseInt(this._DOM.getComputedStyle(element).marginTop);
  return this.getTop(element, root) - topMargin;
}

/**
 * @this {Node}
 */
export function getMaxWidth(node) {
  // * width adjustment for createTestNodeFrom() from Node
  // ? problem: if the node is inline,
  // it may not show its maximum width in the parent context.
  // So we make a block element that shows
  // the maximum width of the node in the current context:
  const tempDiv = this.create();
  this._DOM.insertAtEnd(node, tempDiv);
  const width = this._DOM.getElementOffsetWidth(tempDiv);
  this._DOM.removeNode(tempDiv);
  return width;
}

/**
 * @this {Node}
 */
export function getEmptyNodeHeightByProbe(node, inner = '', margins = true) {
  // An inner is expected for elements with a specific structure,
  // e.g. “<tr><td></td></td></tr>” for a table.
  const wrapper = this.create();
  margins && this._DOM.setStyles(wrapper, { overflow: 'auto' });
  const clone = this._DOM.cloneNodeWrapper(node);
  this._DOM.setInnerHTML(clone, inner);
  this._DOM.insertAtEnd(wrapper, clone);
  this._DOM.insertBefore(node, wrapper);
  const wrapperHeight = this._DOM.getElementOffsetHeight(wrapper);
  this._DOM.removeNode(wrapper);
  return wrapperHeight;
}

/**
 * @this {Node}
 */
export function getLineHeight(node) {
  const testNode = this.createNeutral();
  // if node has padding, this affects so cant be taken bode clone as wrapper // todo comment
  // const testNode = this._DOM.cloneNodeWrapper(node);
  this._DOM.setInnerHTML(testNode, '!');
  this._DOM.setStyles(testNode, {
    display: 'block',
    // ! 'absolute' added extra height to the element:
    // position: 'absolute',
    // left: '-10000px',
    // width: '100%',
  });

  this._DOM.insertAtEnd(node, testNode);
  const lineHeight = this._DOM.getElementOffsetHeight(testNode);
  this._DOM.removeNode(testNode);
  return lineHeight;
}

/**
 * Measures the height a table row takes with the given number of lines in
 * each of its cells, as getTableRowHeight does, exactly.
 *
 * It replaces getTableRowHeight, which reads offsetTop: the height is then
 * the difference of two whole numbers, up to a pixel off, and it is compared
 * with windows that are measured exactly, such as the room left for a row
 * on a page. A copy of the row with the lines is put before the row, and
 * the row moves down by the height the copy takes, with the spacing between
 * rows (see getTop).
 *
 * @this {Node}
 * @param {HTMLElement} tr
 * @param {number} [lines]
 * @returns {number}
 */
// LEGACY(row-geometry): not called. The table measures this height with the
// shells of the row, in the same layouts (see getTableRowShellHeights).
export function getTableRowHeightExactly(tr, lines = 0) {
  const table = tr.closest('table');
  const initialTop = this.getTop(tr, table);
  const clone = this._DOM.cloneNode(tr);
  const text = '!<br />'.repeat(lines);
  [...clone.children].forEach(td => this._DOM.setInnerHTML(td, text));
  this._DOM.insertBefore(tr, clone);
  const endTop = this.getTop(tr, table);
  this._DOM.removeNode(clone);
  return endTop - initialTop;
}

/**
 * @this {Node}
 *
 * Create an empty row by cloning the TR, insert it into the table,
 * add the specified number of lines to it (lines),
 * and detect its actual height through the delta
 * of the tops of the TR following it.
 *
 * LEGACY(row-geometry): not called. See getTableRowHeightExactly.
 */
export function getTableRowHeight(tr, lines = 0) {
  const initialTop = this._DOM.getElementOffsetTop(tr);
  const clone = this._DOM.cloneNode(tr);
  const text = '!<br />'.repeat(lines);
  [...clone.children].forEach(td => this._DOM.setInnerHTML(td, text));
  this._DOM.insertBefore(tr, clone);
  const endTop = this._DOM.getElementOffsetTop(tr);
  this._DOM.removeNode(clone);
  return endTop - initialTop;
}

/**
 * @this {Node}
 *
 * Create an empty row by cloning the TR, insert it into the table,
 * and detect its actual height through the delta
 * of the tops of the TR following it.
 */
// TODO: not used?
export function getTableEmptyRowHeight(tr) {
  const initialTop = this._DOM.getElementOffsetTop(tr);
  const clone = this._DOM.cloneNodeWrapper(tr);
  this._DOM.insertBefore(tr, clone);
  const endTop = this._DOM.getElementOffsetTop(tr);
  this._DOM.removeNode(clone);
  return endTop - initialTop;
}

/**
 * @this {Node}
 *
 * Measures the visual height of a cloned <tr>
 * when one original <td> (without content) is inserted at a time,
 * while all other <td> elements are replaced with minimal placeholders
 * that aim to minimize their impact on row height.
 *
 * This is used to estimate the structural contribution of each TD
 * (its padding, borders, alignment, etc.)
 * to the overall height of the table row, independent of its content.
 *
 * Returns: number[] — an array of heights, where each value represents
 * the height of the <tr> when the corresponding TD is present
 * (in its original DOM position), and the others are minimized.
 *
 * LEGACY(row-geometry): not called. The shells are measured exactly by
 * getTableRowShellHeights, from the cells of the row itself.
 */
export function getTableRowShellHeightByTD(tr) {
  const initialTop = this._DOM.getElementOffsetTop(tr);
  const trClone = this._DOM.cloneNodeWrapper(tr);
  const tdCount = tr.children.length;
  const originalTDs = [...tr.children];

  this._DOM.insertBefore(tr, trClone);

  const trByTdHeights = [];

  for (let i = 0; i < tdCount; i++) {
    const tdPlaceholders = [];

    for (let j = 0; j < tdCount; j++) {
      let td;
      if (j === i) {
        td = this._DOM.cloneNodeWrapper(originalTDs[j]);
        this._DOM.setInnerHTML(td, '');
      } else {
        td = document.createElement('td');
        this._DOM.setInnerHTML(td, '');
        this._DOM.setStyles(td, {
          padding: '0',
          border: 'none',
          verticalAlign: 'top',
          lineHeight: '0',
          minHeight: '0',
          fontSize: '0',
        });
      }
      tdPlaceholders.push(td);
    }

    this._DOM.insertAtEnd(trClone, ...tdPlaceholders);

    const topAfterInsert = this._DOM.getElementOffsetTop(tr);
    const height = topAfterInsert - initialTop;
    trByTdHeights.push(height);

    tdPlaceholders.forEach(td => this._DOM.removeNode(td));
  }

  this._DOM.removeNode(trClone);
  return trByTdHeights;
}

/**
 * Measures, for each cell of a table row, the height the cell takes above
 * and below its content: its padding and its share of the borders.
 * Returns the sum of the two for each cell, in the order of the cells, as
 * getTableRowShellHeightByTD does, and the two parts in `parts`.
 *
 * It replaces getTableRowShellHeightByTD, which inserts a copy of the row
 * with one empty cell at a time and reads offsetTop: the result is rounded
 * to whole pixels, and it costs a layout of the table for each cell. Here
 * the cells of the row itself are measured, in one layout for the whole
 * row. A table is laid out as a whole, so in a long table each layout is
 * slow, and this is done for every row that is cut.
 *
 * The share of a border cannot be read from the styles when the borders are
 * collapsed (border-collapse: collapse): the cell takes half of the border
 * that wins on each of its edges, and that may be the border of the cell
 * next to it, of the row or of the table. getComputedStyle gives the border
 * of the cell itself, and clientTop rounds the share to a whole pixel. So
 * the padding box of each cell is measured: an empty block positioned
 * absolutely with top and bottom 0 takes the padding box of the cell, which
 * is made its containing block for the time of the measurement. The share
 * of a border is the distance from the edge of the cell to the edge of the
 * block. The padding is read from the styles: the layout keeps it in units
 * of 1/64 px, so it may differ from the styles by less than that.
 * The vertical alignment of the cells does not matter here.
 *
 * The cells keep their position afterwards: it is set back as it was in
 * the style attribute.
 *
 * With minRowLines, the height the row takes with that number of lines in
 * each of its cells is measured in the same layout, and returned in
 * `minRowHeight`, as getTableRowHeightExactly gives it: the height of
 * a copy of the row with the lines, with the vertical border-spacing of the
 * table (in the separate border model). The copy keeps the styles of the
 * row and its cells, such as a set height, under which the row does not
 * get. It is not put into the table: with collapsed borders it would be
 * a neighbor of the row and change the shares of its borders. It is put
 * into an empty copy of the table, after the table, where it has the same
 * styles and the widths of the cells, fixed before the split.
 *
 * @this {Node}
 * @param {HTMLElement} tr
 * @param {Object} [options]
 * @param {number} [options.minRowLines]
 * Each part also keeps the top padding of its cell (paddingTop), as read
 * from the styles.
 *
 * @returns {number[] & { parts: { top: number, bottom: number, paddingTop: number }[], minRowHeight?: number }}
 */
export function getTableRowShellHeights(tr, { minRowLines } = {}) {
  const cells = [...this._DOM.getChildren(tr)];
  // * All the styles are read before anything is written.
  const styles = cells.map(cell => this._DOM.getComputedStyle(cell));
  const paddings = styles.map(style => ({
    top: parseFloat(style.paddingTop) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
  }));
  const isStatic = styles.map(style => style.position === 'static');
  const positions = cells.map(cell => cell.style.position);
  cells.forEach((cell, i) => { isStatic[i] && (cell.style.position = 'relative'); });
  const probes = cells.map(cell => {
    const probe = this.createNeutral();
    this._DOM.setStyles(probe, {
      display: 'block',
      position: 'absolute',
      top: '0',
      bottom: '0',
      left: '0',
      width: '0',
      margin: '0',
      padding: '0',
      border: '0',
    });
    this._DOM.insertAtEnd(cell, probe);
    return probe;
  });
  const table = tr.closest('table');
  let copy = null;
  let copyTable = null;
  if (Number.isFinite(minRowLines) && table) {
    copyTable = this._DOM.cloneNodeWrapper(table);
    copy = this._DOM.cloneNode(tr);
    const text = '!<br />'.repeat(minRowLines);
    [...copy.children].forEach(td => this._DOM.setInnerHTML(td, text));
    this._DOM.insertAtEnd(copyTable, copy);
    this._DOM.insertAfter(table, copyTable);
  }
  // * One layout: everything is read here.
  const parts = cells.map((cell, i) => {
    const cellBox = this._DOM.getElementBCR(cell);
    const paddingBox = this._DOM.getElementBCR(probes[i]);
    return {
      top: paddingBox.top - cellBox.top + paddings[i].top,
      bottom: cellBox.bottom - paddingBox.bottom + paddings[i].bottom,
      paddingTop: paddings[i].top,
    };
  });
  const minRowHeight = copy
    ? this._DOM.getElementBCR(copy).height + getVerticalBorderSpacing.call(this, tr)
    : undefined;
  probes.forEach(probe => this._DOM.removeNode(probe));
  copyTable && this._DOM.removeNode(copyTable);
  cells.forEach((cell, i) => { isStatic[i] && (cell.style.position = positions[i]); });
  const shells = parts.map(part => part.top + part.bottom);
  shells.parts = parts;
  if (minRowHeight !== undefined) shells.minRowHeight = minRowHeight;
  return shells;
}

// * The vertical border-spacing of the table of a row, or 0 when the borders
// * are collapsed (then the spacing is not drawn). The computed value is one
// * length for both directions, or two: horizontal, then vertical.
function getVerticalBorderSpacing(tr) {
  const table = tr.closest('table');
  if (!table) return 0;
  const style = this._DOM.getComputedStyle(table);
  if (style.borderCollapse !== 'separate') return 0;
  return parseFloat(String(style.borderSpacing).split(' ').at(-1)) || 0;
}

/**
 * Measures the width of the content box of an element, exactly: the width
 * of its box less its borders and paddings. An inline element has no width
 * of its own, and gives 0.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {number}
 */
export function getContentWidth(element) {
  if (!element || !this._DOM.isElementNode(element)) {
    return 0;
  }
  const style = this._DOM.getComputedStyle(element);
  if (style.display === 'inline' || style.display === 'contents') {
    return 0;
  }
  const shell = [
    style.borderLeftWidth, style.borderRightWidth, style.paddingLeft, style.paddingRight,
  ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
  return Math.max(0, this._DOM.getElementBCR(element).width - shell);
}

/**
 * Measures the distance from the top of the box of an element to the top of
 * its content, exactly: its top border, or its share of a collapsed border
 * in a table cell, and its top padding (see getTableRowShellHeights for why
 * these are measured, not read from the styles).
 *
 * The content is measured by an empty block put in as the first child for
 * the time of the measurement. The element must be a block container whose
 * content starts at the top, such as a table cell aligned to the top (see
 * setMeasurementAlignment) or a grid item.
 *
 * @this {Node}
 * @param {HTMLElement} element
 * @returns {number}
 */
export function getContentTop(element) {
  const probe = this.createNeutralBlock();
  this._DOM.insertAtStart(element, probe);
  const top = this._DOM.getElementBCR(probe).top - this._DOM.getElementBCR(element).top;
  this._DOM.removeNode(probe);
  return top;
}

/**
 * @this {Node}
 */
export function getTableEntries(node) {
  if (!(node instanceof HTMLElement) || node.tagName !== 'TABLE') {
    throw new Error('Expected a <table> element.');
  }

  const nodeEntries = [...node.children].reduce((acc, curr) => {
    const tag = curr.tagName;

    if (tag === 'TBODY') {
      // * The hidden rows that keep the numbers of the rows of a part are
      // * not rows (see _keepNumbersInParts).
      return { ...acc, rows: [...acc.rows, ...[...curr.children].filter(row => !this.isNumberKeeper(row))] };
    }

    if (tag === 'CAPTION') {
      this.markNoBreak(curr);
      return { ...acc, caption: curr };
    }

    if (tag === 'COLGROUP') {
      this.markNoBreak(curr);
      return { ...acc, colgroup: curr };
    }

    if (tag === 'THEAD') {
      this.markNoBreak(curr);
      return { ...acc, thead: curr };
    }

    if (tag === 'TFOOT') {
      this.markNoBreak(curr);
      return { ...acc, tfoot: curr };
    }

    if (tag === 'TR') {
      // A TR directly inside TABLE, for example in a table built with DOM APIs.
      return this.isNumberKeeper(curr) ? acc : { ...acc, rows: [...acc.rows, curr] };
    }

    _isDebug(this) && curr && console.warn('unexpected:', curr);

    return {
      ...acc,
      // The HTML parser keeps some elements directly inside TABLE,
      // for example STYLE, SCRIPT, TEMPLATE and INPUT type=hidden.
      unexpected: [...acc.unexpected, curr],
    };
  }, {
    caption: null,
    thead: null,
    tfoot: null,
    rows: [],
    unexpected: [],
  });

  if (nodeEntries.unexpected.length > 0) {
    _isDebug(this) && console.warn(`something unexpected is found in the table ${node}`);
  }

  return nodeEntries;
}

/**
 * @this {Node}
 *
 * Measure effective Node content height via a temporary neutral probe appended to the Node.
 * The probe's normalized top (relative to Node padding issues) equals the content height because
 * it's placed after all flow content. The probe is removed immediately.
 *
 * Caveat: in grid/table cells the measured height can be misleading.
 * When the row is stretched by neighboring content, the probe lands at a
 * position dictated by the row layout, not by this cell’s own content flow.
 * That means `getNormalizedTop(probe, cell)` may return the stretched row
 * height minus padding, even if the cell’s actual content is much shorter.
 * Use this only when you need “what the layout engine made this box contain”;
 * if you need the cell’s intrinsic content height, measure padding/border
 * separately and cap the content measurement accordingly.
 */
export function getContentHeightByProbe(container, containerComputedStyle) {
  const containerStyle = containerComputedStyle ? containerComputedStyle : this._DOM.getComputedStyle(container);
  const probe = this.createNeutralBlock();
  this._DOM.setStyles(probe, {
    display: 'block',
    padding: '0',
    margin: '0',
    border: '0',
    height: '0',
    clear: 'both',
    visibility: 'hidden',
    contain: 'layout',
  });
  this._DOM.insertAtEnd(container, probe);
  const h = this.getNormalizedTop(probe, container, containerStyle);
  this._DOM.removeNode(probe);
  return h;
}

/**
 * @this {Node}
 *
 * 🤖 Generic bounds resolver: works for a single HTMLElement or an array of HTMLElements.
 * Set want = 'top' or 'bottom' to short-circuit when only one bound is needed.
 *
 * Inputs:
 *  - row: HTMLElement, or an array of HTMLElements (grid row as cells).
 *  - root: HTMLElement against which offsets are measured.
 *  - want: 'top' | 'bottom' | 'both' (default 'both').
 *
 * Returns:
 *  - { top: number, bottom: number } when measurement succeeds.
 *  - { top: undefined, bottom: undefined } and a strictAssert when no valid measurements are found or payload is unexpected.
 */
export function resolveRowBoundsGeneric(row, root, want = 'both') {
  const needTop = want !== 'bottom';
  const needBottom = want !== 'top';

  if (row instanceof HTMLElement) {
    const top = needTop ? this.getTop(row, root) : undefined;
    const bottom = needBottom ? this.getBottom(row, root) : undefined;

    if (needTop && !Number.isFinite(top)) {
      this.strictAssert(false, '[resolveRowBoundsGeneric] failed to measure top for HTMLElement', { row, root, want });
      return { top: undefined, bottom: undefined };
    }
    if (needBottom && !Number.isFinite(bottom)) {
      this.strictAssert(false, '[resolveRowBoundsGeneric] failed to measure bottom for HTMLElement', { row, root, want });
      return { top: undefined, bottom: undefined };
    }

    if (want === 'top') {
      return { top, bottom: top };
    }
    if (want === 'bottom') {
      return { top: bottom, bottom };
    }
    return { top, bottom };
  }

  if (Array.isArray(row)) {
    let minTop = needTop ? Infinity : undefined;
    let maxBottom = needBottom ? -Infinity : undefined;
    let foundTop = false;
    let foundBottom = false;
    row.forEach((cell) => {
      if (!(cell instanceof HTMLElement)) return;
      if (needTop) {
        const top = this.getTop(cell, root);
        if (Number.isFinite(top)) {
          minTop = Math.min(minTop, top);
          foundTop = true;
        }
      }
      if (needBottom) {
        const bottom = this.getBottom(cell, root);
        if (Number.isFinite(bottom)) {
          maxBottom = Math.max(maxBottom, bottom);
          foundBottom = true;
        }
      }
    });
    if (want === 'top') {
      if (!foundTop) {
        this.strictAssert(false, '[resolveRowBoundsGeneric] no valid top found in row array', { row, root, want });
        return { top: undefined, bottom: undefined };
      }
      return { top: minTop, bottom: minTop };
    }
    if (want === 'bottom') {
      if (!foundBottom) {
        this.strictAssert(false, '[resolveRowBoundsGeneric] no valid bottom found in row array', { row, root, want });
        return { top: undefined, bottom: undefined };
      }
      return { top: maxBottom, bottom: maxBottom };
    }
    if (needTop && !foundTop) {
      this.strictAssert(false, '[resolveRowBoundsGeneric] no valid top found in row array', { row, root, want });
      return { top: undefined, bottom: undefined };
    }
    if (needBottom && !foundBottom) {
      this.strictAssert(false, '[resolveRowBoundsGeneric] no valid bottom found in row array', { row, root, want });
      return { top: undefined, bottom: undefined };
    }
    return { top: minTop, bottom: maxBottom };
  }

  this.strictAssert(false, '[resolveRowBoundsGeneric] unexpected row payload', { row, root, want });
  return { top: undefined, bottom: undefined };
}
