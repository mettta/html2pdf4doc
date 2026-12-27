// 🪴 work with children

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('children');

/**
 * Returns a cleaned and normalized list of children for the given element.
 *
 * @relation(PAGINATION-1, scope=function)
 *
 * INTENTION: Prepare children for layout by filtering, wrapping, and flattening
 *            elements that would otherwise interfere with pagination flow.
 *
 * INPUT: A DOM element whose children should be prepared for layout analysis.
 *        Skips style, whitespace, and comment nodes.
 *        Wraps significant text nodes.
 *        Recursively unwraps elements with no offset (e.g., display: contents).
 *        Skips fixed/absolute positioned elements.
 *
 *        If the resulting children break vertical flow,
 *        they are grouped into a complexTextBlock.
 *
 * EXPECTED_RESULTS: A clean, flat array of elements ready to be laid out into pages.
 */
/**
 * @this {Node}
 */
export function getPreparedChildren(element) {
  _isDebug(this) && console.groupCollapsed(`🚸 getPreparedChildren of`, element); // Collapsed
  let children = [];

  // Check children:
  // TODO variants
  // TODO last child
  // TODO first Li

  // fon display:none / contents
  // this._DOM.getElementOffsetParent(currentElement)

  // TODO: to do this check more elegant
  // SEE the context here:
  // this._paragraph.split(node)
  // ...
  // const nodeChildren = this.getPreparedChildren(node);
  // * _collectAndBundleInlineElements (makes ComplexTextBlock) is running extra on complex nodes
  if (this.isComplexTextBlock(element)) {
    children = [...this._DOM.getChildren(element)];
    _isDebug(this) && console.info('🚸 getPreparedChildren: return children for complexTextBlock', children);
    // return children

  } else if (!_hasRenderableChild.call(this, element)) {
    _isDebug(this) && console.info('🪲 getPreparedChildren: empty node, skip & return []', element);
    return [];
  } else {

    // * The text of the element is drawn or not as a whole: in a shadow
    // * host, all its text goes to the slot with no name, and when there is
    // * no such slot, none of it is drawn. It is checked once, before the
    // * text is wrapped (see _isDirectTextDrawn).
    const isTextDrawn = _isDirectTextDrawn.call(this, element);

    // * Studying children
    _isDebug(this) && console.groupCollapsed(`⚗️🚸 distill children`);
    children = [...this._DOM.getChildNodes(element)]
      .reduce(
        (acc, item) => {

          // * filter STYLE, use element.tagName
          if (this.isSTYLE(item)) {
            _isDebug(this) && console.info('🚸 (getPreparedChildren) ignore STYLE', [item]);
            return acc;
          }

          // * Text that is not drawn, the text of a shadow host that no slot
          // * takes, is not content to lay out.
          if (!isTextDrawn && this.isSignificantTextNode(item)) {
            _isDebug(this) && console.info('🚸 (getPreparedChildren) ignore TEXT NODE that is not drawn', [item]);
            return acc;
          }

          // * wrap text node, use element.nodeType
          if (this.isSignificantTextNode(item)) {
            const textNodeWrapper = this.createTextNodeWrapper();
            this._DOM.wrap(item, textNodeWrapper);
            acc.push(textNodeWrapper);
            _isDebug(this) && console.info('🚸 (getPreparedChildren) wrap and return TEXT NODE', [item]);
            return acc;
          }

          // * normal
          if (this._DOM.isElementNode(item)) {

            if (this.shouldSkipFlowElement(item, { context: 'getPreparedChildren' })) {
              return acc;
            }
            const offsetParent = this._DOM.getElementOffsetParent(item);
            // * An element without an offset parent may have no box because
            // * it is not drawn at all, such as a child of a shadow host that
            // * no slot takes. It is not content to lay out: the layout would
            // * put page breaks into it, and they would not be drawn either.
            if (!offsetParent && _isNotDrawn.call(this, item)) {
              _isDebug(this) && console.info('🚸 (getPreparedChildren) ignore an element that is not drawn', [item]);
              return acc;
            }
            if (!offsetParent) {
              // Likely a flowless container (e.g., display: contents).
              // Recursively unwrap its children into the current context.
              const ch = this.getPreparedChildren(item);
              ch.length > 0 && acc.push(...ch);
              _isDebug(this) && console.info('%c🚸 (getPreparedChildren) * no offset parent — unwrapped', 'color:green', ch, [item]);
              return acc;
            }

            acc.push(item);
            _isDebug(this) && console.info('🚸 (getPreparedChildren) * normal node', [item]);
            return acc;
          };

          _isDebug(this) && console.info('%c🚸 (getPreparedChildren) IGNORE whitespace / comment ...', 'color:red', [item]);
          return acc;

        }, []);
    _isDebug(this) && console.groupEnd(`⚗️🚸 distill children`);

    _isDebug(this) && console.info('🚸 distilled children', children);

    // *️⃣ Additional check on already filtered children

    const isMixedInline = _isVerticalFlowDisrupted.call(this, children);
    // const isSingleInline = (children.length == 1)
    //                      && !this.isSyntheticTextWrapper(children[0])
    //                      && this.isInline(children[0]);
    const isParentInlineWrapper = this.isInline(element);

    if (isMixedInline) {
      // * Case: mixed set with inline elements
      // * If the vertical flow is disturbed and the elements are side by side:
      // * bundle and return complexTextBlock(s)
      _isDebug(this) && console.info('🚸 isVerticalFlowDisrupted in children of element', [element]);

      // children = _collectAndBundleInlineElements.call(this, children);
      if (isParentInlineWrapper) {
        // * Case: promote standalone inline wrapper as ComplexTextBlock.
        // * Inline wrapper contains a detected subset of inline elements
        // * but isn’t recognized as part of any inline set
        // * (e.g., a long <tt> string outside of a paragraph or among block elements).
        // * We cannot wrap its content in a ComplexTextBlock and split that block,
        // * as this would break the inline wrapping styles.
        // * Instead, we must send this element itself to the `this.isComplexTextBlock` branch.
        // * That is, start the inline set not inside it, but including it.
        _isDebug(this) && console.info('🎒🚸 parent element is inline wrapper', [element]);
        children = [ _wrapInComplexTextBlock.call(this, element) ];
      } else {
        children = _collectAndBundleInlineElements.call(this, children);
      }
    }
  }

  _isDebug(this) && console.info('🚸 getPreparedChildren:', children);
  _isDebug(this) && console.groupEnd(`🚸 getPreparedChildren of`);
  return children;
}

/**
 * Returns a read-only, flow-filtered list of element children.
 * Skips nodes excluded by shouldSkipFlowElement and ignores text nodes.
 *
 * @this {Node}
 */
export function getFlowChildren(element) {
  if (!element) {
    return [];
  }

  const children = [];
  for (const item of this._DOM.getChildNodes(element)) {
    if (!this._DOM.isElementNode(item)) {
      continue;
    }
    if (this.shouldSkipFlowElement(item, { context: 'getFilteredChildren' })) {
      continue;
    }
    children.push(item);
  }

  return children;
}

/**
 * @this {Node}
 */
export function getFlowFirstChild(element) {
  const preparedChildren = this.getFlowChildren(element);
  return preparedChildren[0];
}

/**
 * @this {Node}
 */
export function getFlowLastChild(element) {
  const preparedChildren = this.getFlowChildren(element);
  return preparedChildren[preparedChildren.length - 1];
}

/**
 * Whether the element is split by a splitter that makes parts of it next to
 * it: a table, a table-like element or a grid (see getSplitChildren). Its
 * parts are new elements in its parent, not its children.
 * Inside a cell of a cut row this works: the parts stay in the cell. But
 * when the cell itself is such an element, for example a table that is an
 * item of a grid, its parts would go into the row, out of the cell the
 * slicer cuts. So the slicer does not split such a cell (see splitCell in
 * getSplitPointsPerCells).
 *
 * @this {Node}
 */
export function isSplitIntoParts(node, nodeComputedStyle = this._DOM.getComputedStyle(node)) {
  return this.isTableNode(node, nodeComputedStyle)
    || this.isTableLikeNode(node, nodeComputedStyle)
    || this.isGrid(node, nodeComputedStyle);
  // LEGACY(any-grid): || this.isGridAutoFlowRow(node, nodeComputedStyle);
}

/**
 * Returns pagination-ready fragments for a given DOM element.
 *
 * @relation(PAGINATION-2, scope=function)
 *
 * INTENTION: Select and apply the correct split strategy based on the element type,
 *            so it can be safely divided across pages or preserved unbroken.
 *
 * INPUT: A DOM node and pagination metrics (firstPageBottom, fullPageHeight, root).
 *        Known types (tables, pre, complex text) invoke specific split functions.
 *        A table and a grid also take firstFullPageHeight: the room they get on
 *        the next page if they move there whole, under the elements that move
 *        with them (see _currentFullPartHeight in rowSplitter.js), and
 *        tailBelow: the height of the bottom edges of the parents that stand
 *        below the element when it is their last child, such as the bottom
 *        padding of a wrapper. Its last part must leave room for them.
 *        With withPauses, a table and a grid are split with pauses between
 *        their rows, for the progress of the layout (see splitWithPauses in
 *        rowSplitter.js), and their children come as a promise: the caller
 *        waits for the result. The pages use it; the slicers, which cannot
 *        wait, do not.
 *        Fallback to getPreparedChildren for generic cases.
 *
 * EXPECTED_RESULTS: An array of elements or fragments suitable for page layout.
 *                   Unbreakable nodes return an empty array.
 */
/**
 * @this {Node}
 */
export function getSplitChildren(node, firstPageBottom, fullPageHeight, root, { firstFullPageHeight, tailBelow, withPauses = false } = {}) {

  let children = [];

  // if (nodeMinHeight && this.isTooSmall(node, nodeMinHeight)) {
  //   _isDebug(this) && console.info('🤎 isTooSmall, return []', node);
  //   return children = [];
  // }

  if (this.isNotBreakable(node)) {
    // don't break apart, thus keep an empty children array
    _isDebug(this) && console.info('🧡 isNotBreakable', node);
    return children = [];

  } else if (this.isComplexTextBlock(node)) {
    _isDebug(this) && console.info('💚 ComplexTextBlock', node);
    return children = this._paragraph.split(node) || [];

  } else if (this.isWrappedTextNode(node)) {
    _isDebug(this) && console.info('💚 TextNode', node);

    return children = this._paragraph.split(node) || [];

  }

  if (!_hasRenderableChild.call(this, node)) {
    _isDebug(this) && console.info('🪲 getSplitChildren: empty node, return []', node);
    return [];
  }

  const nodeComputedStyle = this._DOM.getComputedStyle(node);

  // TODO: Keep nodeComputedStyle in Set for the parent node so that it does not need to be recalculated when queried from within it.

  // ? TABLE now has conditions that overlap with PRE (except for the tag name),
  // ? so let's check it first.
  // FIXME the order of checks
  if (this.isTableNode(node, nodeComputedStyle)) {
    _isDebug(this) && console.info('💚 TABLE', node);
    const params = [node, firstPageBottom, fullPageHeight, root, nodeComputedStyle, { firstFullPageHeight, tailBelow }];
    children = withPauses
      ? this._table.splitWithPauses(...params).then(parts => parts || [])
      : this._table.split(...params) || [];

  } else if (this.isTableLikeNode(node, nodeComputedStyle)) {
    _isDebug(this) && console.info('💚 TABLE like', node);
    children = this._tableLike.split(
      node,
      firstPageBottom,
      fullPageHeight,
      root,
      nodeComputedStyle,
    ) || [];

  } else if (this.isPRE(node, nodeComputedStyle)) {
    _isDebug(this) && console.info('💚 PRE', node);
    children = this._pre.split(
      node,
      firstPageBottom,
      fullPageHeight,
      root,
      nodeComputedStyle,
    ) || [];

  } else if (this.isFlexRow(node, nodeComputedStyle)) {
    _isDebug(this) && console.info('🩷 Flex ROW', node);
    // TODO: make class
    let prepared_children = this.getPreparedChildren(node);
    children = _stripZeroHeightFlexChildren.call(this, prepared_children);

  // LEGACY(any-grid): only a grid whose cells flow by rows went to the grid
  // splitter: } else if (this.isGridAutoFlowRow(node, nodeComputedStyle)) {
  } else if (this.isGrid(node, nodeComputedStyle)) {
    // ** If it is a grid element.
    // ????? Process only some modifications of grids!
    // ***** There's an inline grid check here, too.
    // ***** But since the check for inline is below and real inline children don't get here,
    // ***** it is expected that the current element is either block or actually
    // ***** behaves as a block element in the flow thanks to its content.
    _isDebug(this) && console.info('💜 GRID');
    const params = [node, firstPageBottom, fullPageHeight, root, undefined, { firstFullPageHeight, tailBelow }];
    children = withPauses
      ? this._grid.splitWithPauses(...params).then(parts => parts || [])
      : this._grid.split(...params) || [];


    // TODO LI: если в LI есть UL, маркер может оставаться на прежней странице - см. скрин в телеге.
    // } else if (this.isLiNode(node)) {
    //   // todo
    //   // now make all except UL unbreakable
    //   const liChildren = this.getPreparedChildren(node)
    //     .reduce((acc, child) => {
    //       if (this._DOM.getElementTagName(child) === 'UL') {
    //         acc.push(child);
    //       } else {
    //         // TODO сразу собирать в нейтральный объект
    //         // и проверить display contents!! чтобы брать положение, но отключать стили и влияние на другие
    //         if (acc[acc.length - 1]?.length) {
    //           acc[acc.length - 1].push(child);
    //         } else {
    //           acc.push([child]);
    //         }
    //       }
    //       return acc
    //     }, []);

  } else if (_isTextBlock.call(this, node, nodeComputedStyle)) {
    // * A block with only text and inline elements in it is a paragraph:
    // * it is divided into lines as it is. Preparing its children first
    // * would wrap its text in tags, and each such change makes the browser
    // * lay out the document again before the lines are measured.
    _isDebug(this) && console.info('💚 text block', node);
    children = this._paragraph.split(node) || [];

  } else {
    _isDebug(this) && console.info(`💚 found some node - use main this.getPreparedChildren() for:`, node);
    children = this.getPreparedChildren(node);
  }

  return children
}

/**
 * Tells whether the node is a block whose content is only text and inline
 * elements, such as a paragraph. Only reads.
 * There must be some text in it. A block with only images or other media
 * on its lines is left to the rules for media, which can reduce an image
 * to fit (see getAtomicType and MEDIA_POLICY.md).
 * An inline element is not taken as a text block even with such content:
 * its lines are made blocks when it is divided, and inside an inline
 * element they would break its look, such as its background
 * (see the inline wrapper in getPreparedChildren).
 *
 * @this {Node}
 */
function _isTextBlock(node, nodeComputedStyle) {
  if (this.isInline(node, nodeComputedStyle) || nodeComputedStyle.display === 'contents') {
    return false;
  }

  let hasText = false;
  const hasOnlyInlineContent = (element) => {
    for (const child of this._DOM.getChildNodes(element)) {
      if (this.isSignificantTextNode(child)) {
        hasText = true;
        continue;
      }
      if (!this._DOM.isElementNode(child)) {
        continue;
      }
      if (this.isSTYLE(child) || this.shouldSkipFlowElement(child, { context: 'isTextBlock' })) {
        continue;
      }
      const style = this._DOM.getComputedStyle(child);
      if (style.display === 'none') {
        continue;
      }
      // * The display is read from the style and not taken from isInline,
      // * because an SVG or a formula is not an HTML element, and it can
      // * stand inside a line too.
      if (!_isInlineLevel(style.display) && style.display !== 'contents') {
        return false;
      }
      // * A plain inline element may hold blocks: an unknown tag, such as
      // * a custom element, is inline by default, and the page may put
      // * paragraphs inside it. An inline-block, an image or an SVG keeps
      // * its content inside itself, as one piece of a line.
      if (this.isPlainInline(child, style) && !hasOnlyInlineContent(child)) {
        return false;
      }
    }
    return true;
  };

  return hasOnlyInlineContent(node) && hasText;
}

function _isInlineLevel(display) {
  return display.startsWith('inline') || display === 'math' || display === 'ruby';
}

/**
 * An inline element whose content runs on in the lines of its parent, as
 * the text of a link does. An image, an SVG, a formula or an inline-block
 * is a whole piece of a line, and its content is not part of the lines.
 *
 * @this {Node}
 */
export function isPlainInline(element, style) {
  return (style.display === 'inline' || style.display === 'contents')
    && element.namespaceURI === 'http://www.w3.org/1999/xhtml'
    && !this.isReplacedElement(element);
}

/**
 * @this {Node}
 */
export function getFirstChildrenChain(node, stopFn = null, { skipFloat = false } = {}) {
  const chain = []

  if (!node || !this || !this._DOM) {
    return chain
  }

  let current = node

  // 🤖 Track the leading edge of the layout tree by following the foremost child at each depth.
  while (current) {
    // * A group of lines holds the content of its lines, with the inline
    // * elements of the page in it. Nothing inside a line takes part in the
    // * edges of the flow, so the chain does not go into it.
    if (this.isWrappedTextGroup(current)) {
      break
    }

    let child = this._DOM.getFirstElementChild(current)

    while (child) {
      // 🤖 Skip invisible shells so the traversal hugs the actual flow boundary.
      if (this.shouldSkipFlowElement(child, { context: 'getFirstChildren:firstChild' })) {
        child = this._DOM.getRightNeighbor(child)
        continue
      }
      // Optional: allow callers (e.g. collapse heuristics) to skip floats
      // without breaking the chain; the next sibling becomes the new candidate.
      if (skipFloat && this.isRegisteredFloatElement(child)) {
        child = this._DOM.getRightNeighbor(child)
        continue
      }
      break
    }

    if (!child) {
      // 🤖 Stop when the forward contour runs out of participating children.
      break
    }

    if (this.isSyntheticTextWrapper(child)) {
      // 🤖 Hitting a wrapped text node means the linear flow turns into inline glyphs.
      break
    }

    if (stopFn && stopFn(child, current, chain)) {
      break
    }

    chain.push(child)
    current = child
  }

  return chain
}

/**
 * @this {Node}
 */
export function getLastChildrenChain(node, stopFn = null, { skipFloat = false } = {}) {
  const chain = []

  if (!node || !this || !this._DOM) {
    return chain
  }

  let current = node

  // 🤖 Trace the trailing edge of the layout tree by diving into rearmost children.
  while (current) {
    // * A group of lines holds the content of its lines, with the inline
    // * elements of the page in it. Nothing inside a line takes part in the
    // * edges of the flow, so the chain does not go into it.
    if (this.isWrappedTextGroup(current)) {
      break
    }

    let child = this._DOM.getLastElementChild(current)

    while (child) {
      // 🤖 Skip invisible shells so the descent hugs the lower flow outline.
      if (this.shouldSkipFlowElement(child, { context: 'getLastChildren:lastChild' })) {
        child = this._DOM.getLeftNeighbor(child)
        continue
      }
      // Optional: allow callers (e.g. collapse heuristics) to skip floats
      // without breaking the chain; the previous sibling becomes the new candidate.
      if (skipFloat && this.isRegisteredFloatElement(child)) {
        child = this._DOM.getLeftNeighbor(child)
        continue
      }
      break
    }

    if (!child) {
      // 🤖 Stop when the backward contour loses participating descendants.
      break
    }

    if (this.isSyntheticTextWrapper(child)) {
      // 🤖 Encountering a wrapped text node signals the flow collapses into inline text.
      break
    }

    if (stopFn && stopFn(child, current, chain)) {
      break
    }

    chain.push(child)
    current = child
  }

  return chain
}

/**
 *  Special-case compatibility heuristic for user-generated HTML.
 *  Returns true only for an ignorable empty spacer paragraph (<P>) that can be
 *  safely skipped as a page-start candidate.
 *
 *  Why this exists:
 *  - some editors insert empty paragraphs as spacing artifacts;
 *  - such paragraph can become a page-start candidate near a forced break
 *    (for example, before a heading that must start a new page);
 *  - this may produce an unjustified blank page with only that empty paragraph.
 *
 *  Criteria:
 *  - node is <P>;
 *  - structurally empty (no element children, no non-whitespace text;
 *    comments/non-visual nodes are ignored);
 *  - resulting layout box height is zero (offsetHeight === 0).
 *
 *  Any visible/content-carrying paragraph must return false.
 */
export function isIgnorableSpacerParagraph(element) {
    if (!element || this._DOM.getElementTagName(element) !== 'P') {
      return false;
    }

    if (!this.isStructurallyEmptyNode(element)) {
      return false;
    }

    const hasZeroHeight = this._DOM.getElementOffsetHeight(element) === 0;
    if (!hasZeroHeight) {
      return false;
    }

    return true;
  }

/**
 * Checks whether a node is structurally empty by child-node composition.
 *
 * INTENTION: Distinguish truly empty wrappers from nodes carrying real content.
 *
 * RULES:
 * - any element child => non-empty;
 * - text nodes are allowed only when they are whitespace-only;
 * - comments and other non-visual node types are ignored.
 *
 * EXPECTED_RESULT:
 * - returns true when the node has no element children and no significant text.
 *
 * @this {Node}
 * @param {Element} node
 * @returns {boolean}
 */
export function isStructurallyEmptyNode(node) {
  const childNodes = this._DOM.getChildNodes(node);
  for (const child of childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      return false;
    }
    if (child.nodeType === Node.TEXT_NODE) {
      if ((child.nodeValue || '').trim() !== '') {
        return false;
      }
      continue; // whitespace-only text node
    }
    // Ignore comments and other non-rendering nodes.
    continue;
  }

  return true;
}

// 🔒 private

/**
 * Groups consecutive inline elements into a single complexTextBlock container.
 *
 * @relation(PAGINATION-4, scope=function)
 *
 * INTENTION: Ensure layout correctness by bundling inline siblings that appear side-by-side
 *            into a unified block-level wrapper, allowing them to be treated as a single unit during pagination.
 *
 * INPUT: An array of DOM elements, where some may be inline (e.g., <span>, <em>, etc.).
 *        Iterates through the list and wraps sequences of inline elements into a single
 *        complexTextBlock container.
 *        Block elements interrupt grouping and are added as-is.
 *
 * EXPECTED_RESULTS: Returns a new array of elements where inline runs are grouped.
 *
 * @this {Node}
 */
function _collectAndBundleInlineElements(children) {

  let complexTextBlock = null;
  const newChildren = [];

  children.forEach(child => {
    if (this.isInline(child)) {
      if (!complexTextBlock) {
        // the first inline child
        complexTextBlock = _wrapInComplexTextBlock.call(this, child);
        newChildren.push(complexTextBlock);
      }
      // not the first inline child
      this._DOM.insertAtEnd(complexTextBlock, child)
    } else {
      // A block child is encountered,
      // so interrupt the collection of elements in the complexTextBlock:
      complexTextBlock = null;
      newChildren.push(child);
    }
  })

  return newChildren
}

/**
 * Wrap element into a single complexTextBlock container.
 *
 * @this {Node}
 */
function _wrapInComplexTextBlock(element) {
  const complexTextBlock = this.createComplexTextBlock();
  this._DOM.wrap(element, complexTextBlock);
  return complexTextBlock
}

function _stripZeroHeightFlexChildren(children) {
  // TODO #need_test: add fixtures with flex rows mixing zero-height service nodes and flowing content.
  const filtered = children.filter(child => {
    const height = this._DOM.getElementOffsetHeight(child);
    if (height > 0) {
      return true;
    }
    // 🤖 Zero-height flex children should not influence slicing;
    //    their overflow is carried by siblings.
    return false;
  });
  return filtered.length > 0 ? filtered : children;
}

/**
 * @this {Node}
 */
function _isVerticalFlowDisrupted(arrayOfElements) {
  return arrayOfElements.some(

    (current, currentIndex, array) => {
      const currentElement = current;
      const nextElement = array[currentIndex + 1];

      if (!nextElement) {
        return false
      };
      const isTrue = this._DOM.getElementOffsetBottom(currentElement) > this._DOM.getElementOffsetTop(nextElement);
      return isTrue;
    }
  )
}

/**
 * Whether an HTML element is not drawn: it has no box, and not because of
 * display: contents, whose children are drawn in its place. Such is
 * a child of a shadow host that no slot takes. Only reads.
 * An SVG or a MathML element has no offsets of its own, and is left to the
 * code that handles it.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
function _isNotDrawn(element) {
  if (!(element instanceof HTMLElement)) return false;
  if (this._DOM.getComputedStyle(element).display === 'contents') return false;
  return element.getClientRects().length === 0;
}

/**
 * Whether the text right inside an element is drawn. All of it is drawn
 * or none: in a shadow host it goes to the slot with no name, if there is
 * one. So only the first piece of text is checked, with a range, before
 * any change of the DOM. An element without text gets true.
 *
 * @this {Node}
 * @param {Element} element
 * @returns {boolean}
 */
function _isDirectTextDrawn(element) {
  const text = [...this._DOM.getChildNodes(element)].find(node => this.isSignificantTextNode(node));
  if (!text) return true;
  const range = document.createRange();
  range.selectNodeContents(text);
  return range.getClientRects().length > 0;
}

function _hasRenderableChild(node) {
  // 🤖 Linear scan: O(k) over childNodes, stops as soon as a renderable child is found,
  //    so real-world nodes exit early while truly empty nodes avoid deeper processing.
  let child = node.firstChild;
  while (child) {
    if (this._DOM.isElementNode(child)) {
      if (!this.shouldSkipFlowElement(child, { context: 'hasRenderableChild' })) {
        return true;
      }
    } else if (this.isSignificantTextNode(child)) {
      return true;
    }
    child = child.nextSibling;
  }
  return false;
}
