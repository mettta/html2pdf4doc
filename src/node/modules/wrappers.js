// 🫔 wrappers

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('wrappers');

/**
* @this {Node}
*/
export function wrapNodeChildrenWithNeutralBlock(node) {
  const children = this._DOM.getChildren(node);
  const wrapper = this.createNeutralBlock();
  this._DOM.insertAtStart(wrapper, ...children);
  this._DOM.insertAtStart(node, wrapper);
  return wrapper
}

// * The elements whose text is not wrapped: a PRE is adapted as a whole, its
// * long lines wrap and its long words break with it (see _wrapPreformatted
// * in wideContent.js), and the text of a
// * script, a style, a form field, an SVG or a formula is not text of the
// * page, or an element inside it would break it.
const LONG_TOKEN_SKIP_TAGS = new Set(['PRE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'svg', 'math']);

/**
 * Finds the text nodes under `node` that hold a long word: a run of
 * characters without spaces of at least `minTokenLength` characters, such
 * as a URL, a hash or a long identifier.
 *
 * Only strings are read: no position or style of an element, so the search
 * costs no layout. The subtrees of LONG_TOKEN_SKIP_TAGS, and the elements
 * the library has already made (neutral wrappers and the words wrapped
 * before), are skipped.
 *
 * @this {Node}
 * @param {Element} node
 * @param {Object} options
 * @param {number} options.minTokenLength
 * @returns {Text[]}
 */
export function findLongTokenTextNodes(node, { minTokenLength }) {
  const longToken = new RegExp(`\\S{${minTokenLength},}`);
  const skipTags = new Set([
    ...LONG_TOKEN_SKIP_TAGS,
    this._selector.neutral.toUpperCase(),
    this._selector.softToken.toUpperCase(),
  ]);
  const textNodes = [];
  // * A stack instead of a TreeWalker, so that a skipped element skips its
  // * whole subtree.
  const stack = [node];
  while (stack.length) {
    const current = stack.pop();
    if (this._DOM.isTextNode(current)) {
      const text = this._DOM.getNodeValue(current);
      text && text.length >= minTokenLength && longToken.test(text) && textNodes.push(current);
      continue;
    }
    if (!this._DOM.isElementNode(current) || skipTags.has(this._DOM.getElementTagName(current))) continue;
    const children = this._DOM.getChildNodes(current);
    for (let i = children.length - 1; i >= 0; i -= 1) {
      stack.push(children[i]);
    }
  }
  return textNodes;
}

/**
 * Lets each long word in the given text nodes break anywhere, and changes
 * nothing else in the text.
 *
 * Each word of at least `minTokenLength` characters is put into its own
 * inline element (softToken), which allows a break inside the word
 * (overflow-wrap: anywhere, see style.js). The text around it stays as it
 * was, with its own rules. Unlike overflow-wrap: break-word, `anywhere`
 * also lowers the smallest width of the content, so a column of a table
 * with such a word can become narrower than the word.
 *
 * All text nodes are changed in one go, after they are found, so the
 * browser lays out the document once for all of them.
 *
 * @this {Node}
 * @param {Text[]} textNodes
 * @param {Object} options
 * @param {number} options.minTokenLength
 * @returns {number} the number of words wrapped
 */
export function wrapLongTokenTextNodes(textNodes, { minTokenLength }) {
  const token = /\S+/g;
  let wrapped = 0;
  textNodes.forEach(textNode => {
    const text = this._DOM.getNodeValue(textNode);
    const fragment = this._DOM.createDocumentFragment();
    let lastIndex = 0;
    let match;
    token.lastIndex = 0;
    while ((match = token.exec(text)) !== null) {
      if (match[0].length < minTokenLength) continue;
      if (match.index > lastIndex) {
        fragment.append(this._DOM.document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const softToken = this.createSoftToken();
      softToken.textContent = match[0];
      fragment.append(softToken);
      lastIndex = match.index + match[0].length;
      wrapped += 1;
    }
    if (!lastIndex) return;
    if (lastIndex < text.length) {
      fragment.append(this._DOM.document.createTextNode(text.slice(lastIndex)));
    }
    this._DOM.insertBefore(textNode, fragment);
    this._DOM.removeNode(textNode);
  });
  return wrapped;
}
