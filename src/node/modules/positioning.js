// 🧭 positioning

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('positioning');

/**
 * @this {Node}
 */
export function isFirstChildOfFirstChild(element, rootElement) {
  if (!element || !this._DOM.getParentNode(element)) {
    return false;
  }

  let currentElement = element;

  while (this._DOM.getParentNode(currentElement) && currentElement !== rootElement) {
    if (this._DOM.getFirstElementChild(this._DOM.getParentNode(currentElement)) !== currentElement) {
      return false;
    }

    currentElement = this._DOM.getParentNode(currentElement);
  }

  // * Making sure we get to the end,
  // * and don't exit with "false" until the end of the check.
  return currentElement === rootElement;
}

/**
 * @this {Node}
 */
export function isLastChildOfLastChild(element, rootElement) {
  if (!element || !this._DOM.getParentNode(element)) {
    return false;
  }

  let currentElement = element;

  // *** moving up
  while (this._DOM.getParentNode(currentElement) && currentElement !== rootElement) {

    // *** if we're at the root, we move to the right
    if (this._DOM.getParentNode(currentElement) === rootElement) {

      // ! in Pages we inserted an element 'html2pdf4doc-content-flow-end'
      // ! at the end of the content flow.
      // ! Therefore, in the last step of the check, we should not check the last child,
      // ! but the matchings of the nextSibling.
      // ? ...and some plugins like to insert themselves at the end of the body.
      // ? So let's check that stupidity too..
      let _next = this._DOM.getRightNeighbor(currentElement);

      while (!this._DOM.getElementOffsetHeight(_next) && !this._DOM.getElementOffsetWidth(_next)) {
        // *** move to the right
        _next = this._DOM.getRightNeighbor(_next);
        // *** and see if we've reached the end
        if (this.isContentFlowEnd(_next)) {
          return true;
        }
      }
      // *** see if we've reached the end
      return this.isContentFlowEnd(_next);
    }

    // *** and while we're still not at the root, we're moving up
    if (this._DOM.getLastElementChild(this._DOM.getParentNode(currentElement)) !== currentElement) {
      return false;
    }

    currentElement = this._DOM.getParentNode(currentElement);
  }

  // * Making sure we get to the end,
  // * and don't exit with "false" until the end of the check.
  return currentElement === rootElement;
}

// LEGACY(paragraph-lines): called only by the methods of Paragraph with the
// same mark, which are not called (see Paragraph.split).
/**
 * @this {Node}
 */
export function isVerticalDrop(first, second) {
  // * (-1): Browser subpixel rounding fix.
  const firstBottom = this._DOM.getElementOffsetBottom(first);
  const secondTop = this._DOM.getElementOffsetTop(second);
  const delta = secondTop - firstBottom;
  const vert = delta > (-2);
  _isDebug(this) && console.log('%c isVerticalDrop?', "font-weight:bold", vert,
    '\n delta', delta,
    '\n firstBottom', firstBottom, [first],
    '\n secondTop', secondTop, [second],
  );
  return vert;
}

/**
 * Aligns the content of a cell to the top while the slicer measures it, and
 * takes the alignment back after (on = false).
 *
 * The slicer counts the positions in a cell from the top of its content, and
 * a cell aligned to the middle or the bottom would move its content down by
 * the free space of the row. Only the alignment is set. The cell is not made
 * positioned: the positions are differences of getBoundingClientRect, which
 * do not depend on the offset parent, and a positioned cell would only move
 * the absolutely positioned elements in it, which the slicer does not
 * measure. This replaces setInitStyle in the slicer.
 *
 * @this {Node}
 */
export function setMeasurementAlignment(on, rootNode, rootComputedStyle) {
  const INIT_ALI_SELECTOR = '[init-vertical-align]';
  const UTILITY_ALI = 'top';
  if (on) {
    const style = rootComputedStyle || this._DOM.getComputedStyle(rootNode);
    if (style.verticalAlign !== UTILITY_ALI) {
      setUtilityStyle.call(this, rootNode, 'vertical-align', UTILITY_ALI, INIT_ALI_SELECTOR);
    }
    return;
  }
  restoreStyle.call(this, rootNode, 'vertical-align', INIT_ALI_SELECTOR);
}

// * Sets a style property of the element for the time of a measurement,
// * and keeps the value the element had in its style attribute (empty when
// * it had none, with its !important) in the given attribute, so that
// * restoreStyle puts back exactly that. Only the style attribute is
// * changed, so putting it back as it was gives the element its own value
// * again, wherever it comes from: the styles of the document, an attribute
// * of the tag (such as valign) or the style attribute. Writing the value
// * read from the computed style instead would leave it in the style
// * attribute, where the element did not have it.
function setUtilityStyle(element, property, value, attribute) {
  const saved = element.style.getPropertyValue(property);
  const priority = element.style.getPropertyPriority(property);
  this._DOM.setAttribute(element, attribute, priority ? `${saved} !${priority}` : saved);
  this._DOM.setStyles(element, { [property]: value });
}

function restoreStyle(element, property, attribute) {
  const saved = this._DOM.getAttribute(element, attribute);
  if (saved == null) {
    return;
  }
  const [value, priority = ''] = saved.split(' !');
  this._DOM.setStyles(element, { [property]: [value, priority] });
  this._DOM.removeAttribute(element, attribute);
}

/**
 * LEGACY(grid-init-style): not called. It made an element positioned and
 * aligned it to the top for the time of a measurement. The slicer uses
 * setMeasurementAlignment, which sets only the alignment of a cell, and the
 * grid keeps its own styles for the time of its split (see split in
 * grid.js).
 *
 * @this {Node}
 */
export function setInitStyle(on, rootNode, rootComputedStyle) {
  const INIT_POS_SELECTOR = '[init-position]';
  const INIT_ALI_SELECTOR = '[init-vertical-align]';
  const UTILITY_POS = 'relative';
  const UTILITY_ALI = 'top';

  const _rootComputedStyle = rootComputedStyle
    ? rootComputedStyle
    : this._DOM.getComputedStyle(rootNode);

  const initPositionValue = _rootComputedStyle.position;
  const initVerticalAlignValue = _rootComputedStyle.verticalAlign;

  if (on) {
    // set
    if (initPositionValue != UTILITY_POS) {
      setUtilityStyle.call(this, rootNode, 'position', UTILITY_POS, INIT_POS_SELECTOR);
    }
    if (initVerticalAlignValue != UTILITY_ALI) {
      setUtilityStyle.call(this, rootNode, 'vertical-align', UTILITY_ALI, INIT_ALI_SELECTOR);
    }
  } else {
    // back
    // * The style attribute gets back exactly what it had (see setUtilityStyle).
    restoreStyle.call(this, rootNode, 'position', INIT_POS_SELECTOR);
    restoreStyle.call(this, rootNode, 'vertical-align', INIT_ALI_SELECTOR);
  }
}

/**
 * Resolves the given element to a descendant that actually participates in the
 * normal document flow (has an offset parent). Hidden wrappers (display:none,
 * visibility:collapse, position:fixed) are treated as non-flow and return null.
 * Flow-only wrappers (display:contents) are traversed according to the preferred
 * direction.
 *
 *
 * It is the helper that walks down through “transparent” wrappers (e.g. display:contents)
 * until it finds a node that actually has layout geometry (offsetParent).
 *
 * The prefer option controls where to descend when the current node has multiple children:
 * * prefer: 'self' (default) –
 *   only unwrap if the current element is a thin wrapper;
 *   once we reach a child that owns a box, we stop.
 * * prefer: 'first' –
 *   follow the first element child in each wrapper layer.
 *   Useful when we’re looking for the leading edge of a chain
 *   (e.g., climbing up through first-child wrappers).
 * * prefer: 'last' –
 *   follow the last element child instead, so we land on whatever contributes
 *   the trailing edge (used when inspecting previous siblings in tail logic).
 *
 * @param {Element} element - Starting element.
 * @param {Object} [options]
 * @param {('self'|'first'|'last')} [options.prefer='self'] - When traversal is
 *        needed (e.g. display:contents), chooses which child should be inspected.
 * @returns {Element|null} element that owns a layout box, or null if no such box exists.
 */
export function resolveFlowBoxElement(element, { prefer = 'self' } = {}) {
  if (!element) return null;

  const pickChild = (node) => {
    if (prefer === 'last') {
      return this._DOM.getLastElementChild(node);
    }
    if (prefer === 'first' || prefer === 'self') {
      return this._DOM.getFirstElementChild(node);
    }
    return null;
  };

  const visited = new Set();
  let current = element;

  while (current && !visited.has(current)) {
    visited.add(current);

    const offsetParent = this._DOM.getElementOffsetParent(current);
    if (offsetParent) {
      return current;
    }

    const style = this._DOM.getComputedStyle(current);
    if (!style) {
      return null;
    }

    if (this.shouldSkipFlowElement(current, { context: 'resolveFlowElement', computedStyle: style })) {
      return null;
    }

    if (style.display === 'contents') {
      const next = pickChild.call(this, current);
      if (!next) {
        return null;
      }
      current = next;
      continue;
    }

    // The element has no offset parent and is not a flow wrapper.
    // Treat it as non-flow to avoid incorrect measurements.
    return null;
  }

  return null;
}
