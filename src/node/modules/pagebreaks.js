// 🚧 pageBreaks

import { debugFor } from '../utils/debugFor.js';
import { withLegacySelector } from '../../selector.js';
const _isDebug = debugFor('pageBreaks');

// * CONTRACTS:  helper functions may return tri-state values
// - Element   → success (always a NEW candidate, never the origin element).
// - null      → searched but found nothing usable within bounds
//               (skip rules have already passed through hidden wrappers).
// - undefined → interrupted by page start / vertical limit;
//               indicates “stop semantic improvement” rather than “not found”.

/**
 * Try to improve a forcibly requested page start by walking to a better anchor.
 * Moves up via first-child parents
 * // (and we do not consider isNoHanging to be a weaker rule)
 * until no further safe movement is possible.
 *
 * @this {Node}
 * @param {Element} element - Starting element (current page-start candidate).
 * @param {Element} root - Pagination root (upper boundary for traversals).
 * @returns {Element} - Final anchor element to use as the forced page start.
 */
export function findBetterForcedPageStarter(element, root) {
  let current = element;

  while (true) {
    const firstChildParent = this.findFirstChildParent(current, root);
    if (firstChildParent && firstChildParent !== current) {
      current = firstChildParent;
      continue;
    }

    // * do not consider isNoHanging to be a weaker rule
    // const left = getFlowLeftNeighbor.call(this, current, 'findBetterForcedPageStarter:left');
    // if (left && this.isNoHanging(left)) {
    //   current = left;
    //   continue;
    // }

    break;
  }

  return current;
}

/**
 * Compute a semantically better page-start candidate within limits.
 *
 * Algorithm:
 * 1) Establish a stable baseline `betterCandidate` using `findFirstChildParentFromPage`.
 * 2) Iteratively improve by scanning left (`findPreviousNonHangingsFromPage`) and up
 *    (`findFirstChildParentFromPage`) while staying within the page/top limits.
 * 3) If we hit a limit (tri-state `undefined`) or cross the top boundary, stop semantic
 *    improvement and fall back to `betterCandidate`.
 * 4) Normalize the result so it never goes above the limit, is not after the flow start,
 *    and is not a skipped/hidden element.
 *
 * Returns an {Element} that is inside limits.
 * It may equal `pageStart` or `lastPageStart` after normalization.
 *
 * @this {Node}
 * @param {Element} pageStart - Current page-start anchor of the page being laid out.
 * @param {Element} lastPageStart - Anchor of the previous page (left/top limit).
 * @param {Element} root - Pagination root container.
 * @returns {Element} - A safe, normalized page-start element for the current page.
 */
export function findBetterPageStart(pageStart, lastPageStart, root, room) {
  _isDebug(this) && console.group('➗ findBetterPageStart');
  let interruptedWithUndefined = false;
  // ** undefined from helpers => we touched a hard limit (page start / top limit)
  let interruptedWithLimit = false;
  // ** secondary guard: reached left neighbor limit (last page start)
  let reachedLeftLimit = false;

  // * Y-threshold: nothing above (smaller than) this coordinate can be returned;
  // * limited to the element from which the last registered page starts:
  const topLimit = lastPageStart ? this.getTop(lastPageStart, root) : 0;

  _isDebug(this) && console.log(
    "Start calculations:",
    { pageStart, lastPageStart, root, topLimit },
  );

  // ** Stable baseline: prefer upward first-child parent unless it crosses the top limit.
  // * Let's keep a stable intermediate improvement here, based on findFirstChildParent.
  // * If helper fails (null/undefined), do not pick a candidate above the limit.
  const fcpp = this.findFirstChildParentFromPage(pageStart, topLimit, root);
  let betterCandidate;
  if (fcpp) {
    betterCandidate = fcpp;
  } else {
    const psTop = this.getTop(pageStart, root);
    // * If pageStart is above the limit, fall back to lastPageStart; else keep pageStart.
    betterCandidate = (psTop < topLimit) ? lastPageStart : pageStart;
  }

  _isDebug(this) && console.log("betterCandidate:", betterCandidate,);

  let currentCandidate = betterCandidate;
  // ** Set when the left pass stops at the page start; see below.
  let lastNoHangingBeforeCandidate = null;

  // ** Improvement passes: try left (no-hanging) then up (first-child parent)
  while (true) {
    // * ⬅ * Going left/up on “no hanging” until we reach the limit.
    const previousCandidate = this.findPreviousNonHangingsFromPage(
      currentCandidate,
      topLimit,
      root
    ); // *** returns new element, undefined or null
    if (previousCandidate === undefined) {
      _isDebug(this) && console.warn('🫥 previousCandidate', previousCandidate);
      interruptedWithUndefined = true;
      // * The chain of no-hanging elements before the candidate reaches
      // * the start of the page, so the whole chain cannot move to the next page:
      // * there it would meet the same situation.
      // * The no-hanging rule exists to keep an element with the content it
      // * introduces (see _prepareNoHangingElements in pages.js), so the break
      // * goes above the last no-hanging element of the chain: that element
      // * moves to the next page with the content, and the rest of the chain stays.
      // * The step is taken only if that element is not the page start itself,
      // * and only if the candidate is the content and not a no-hanging element:
      // * a no-hanging candidate already goes to the next page with the content.
      lastNoHangingBeforeCandidate = this.isNoHanging(currentCandidate)
        ? null
        : this.findPreviousNonHangingsFromPage(
          currentCandidate,
          topLimit,
          root,
          { maxSteps: 1 },
        ) || null;
      break;
    }
    _isDebug(this) && console.log('• previousCandidate', { previousCandidate });
    if (previousCandidate) {
      currentCandidate = previousCandidate;
      continue;
    }
    _isDebug(this) && console.log('• update currentCandidate', { previousCandidate });

    // * ⬆ * Going up, through the first children.
    const firstChildParent = this.findFirstChildParentFromPage(
      currentCandidate,
      topLimit,
      root
    ); // *** returns new element, undefined or null
    if (firstChildParent === undefined) {
      _isDebug(this) && console.warn('🫥 firstChildParent', firstChildParent);
      interruptedWithUndefined = true;
      break;
    }
    _isDebug(this) && console.log('• firstChildParent', { firstChildParent });
    if (firstChildParent) {
      currentCandidate = firstChildParent;
      continue;
    }
    _isDebug(this) && console.log('• update currentCandidate', { firstChildParent });

    break;
  }

  // ! Now in the case of a long enough sequence of “previous candidates”,
  // ! we abolish the rule at all, and split the node inside the shell
  // ! with a single child (like headers).

  // * We should be able to check “start of last page” here:
  // * - as the previous element (left)
  // * - as the parent element (up)

  if (currentCandidate == lastPageStart || this.getTop(currentCandidate, root) < topLimit) {
    interruptedWithLimit = true;
    _isDebug(this) && console.log('☝️ Top page limit has been reached', currentCandidate);
  }

  // TODO: needs more tests
  const prev = getFlowLeftNeighbor.call(this, currentCandidate, 'findBetterPageStart:leftCheck');
  if (prev == lastPageStart) {
    reachedLeftLimit = true;
    _isDebug(this) && console.log('👈 Left limit has been reached (left neighbor is the last page start)', prev, betterCandidate);
  }

  // ** If we hit any limit, fall back to the baseline; otherwise take the improved candidate
  // * If `undefined` is returned, it means that we have reached the limit
  // * in one of the directions (past page start). Therefore we cancel attempts
  // * to improve the page break semantically and leave only geometric improvement.
  let result = currentCandidate;

  if (interruptedWithUndefined || interruptedWithLimit) {
    // * Keep at least the last no-hanging element with the content, if found.
    result = lastNoHangingBeforeCandidate || betterCandidate;
  } else if (reachedLeftLimit && (currentCandidate === betterCandidate || currentCandidate === lastPageStart)) {
    // * Left limit tells us there is no neighbor to move to, but it should not discard
    // * a better candidate unless we effectively stayed at the baseline.
    result = betterCandidate;
  }

  // ** Normalize 1/3: never return a node physically above the limit
  if (this.getTop(result, root) < topLimit) {
    result = lastPageStart;
  }

  // ** Normalize 2/3: don't start immediately after the content flow start marker
  if (this.isAfterContentFlowStart(result)) {
    // * The whole chain from the start of the content would move, which gives
    // * nothing: the next page would start with the same chain. As when the chain
    // * reaches a page start (see the left pass above), the break goes above
    // * the last no-hanging element, unless that element starts the content itself.
    const lastNoHanging = lastNoHangingBeforeCandidate
      || (this.isNoHanging(betterCandidate)
        ? null
        : this.findPreviousNonHangingsFromPage(betterCandidate, topLimit, root, { maxSteps: 1 }))
      || null;
    result = (lastNoHanging && !this.isAfterContentFlowStart(lastNoHanging))
      ? lastNoHanging
      : pageStart;
  }

  // * Geometry comes before the no-hanging rule. The elements above the
  // * baseline move only when the first piece of the page start still fits a
  // * page under them: a move would leave a page with the headings alone, or
  // * send the content past the bottom of the page. When the whole chain
  // * does not fit, the last no-hanging element moves alone, if it fits.
  // * Otherwise the page starts at the baseline.
  // * The first piece is inside the page start. When the whole of the page
  // * start, with what it draws below its box, such as a paragraph with a
  // * negative margin or a float, fits under the elements that move, so does
  // * the piece, and it is not measured: that changes the document and costs
  // * a layout. scrollHeight counts what is drawn below the box, inside the
  // * top border; it is 0 for an inline element.
  if (room && result !== betterCandidate && result !== lastPageStart
    && Math.max(this.getBottom(pageStart, root), this.getTop(pageStart, root) + pageStart.clientTop + pageStart.scrollHeight)
      - this.getTop(result, root) > room) {
    const firstPieceBottom = this.getFirstPieceBottom(pageStart, root);
    const fitsUnder = element => firstPieceBottom - this.getTop(element, root) <= room;
    if (firstPieceBottom !== null && !fitsUnder(result)) {
      const lastNoHanging = this.isNoHanging(betterCandidate)
        ? null
        : this.findPreviousNonHangingsFromPage(betterCandidate, topLimit, root, { maxSteps: 1 });
      result = lastNoHanging && !this.isAfterContentFlowStart(lastNoHanging) && fitsUnder(lastNoHanging)
        ? lastNoHanging
        : betterCandidate;
    }
  }

  // ** Normalize 3/3: avoid returning a skipped/hidden wrapper; prefer baseline fallback.
  // **    If the chosen candidate is skipped/hidden,
  // **    we do NOT accept it as a final anchor. We are no longer searching
  // **    (no further left/up passes), so instead of “continuing past”,
  // **    we resolve or roll back:
  // **      - Prefer `betterCandidate` if it is flow-visible.
  // **      - Otherwise fall back to `lastPageStart`.
  if (this.shouldSkipFlowElement(result, { context: 'findBetterPageStart:result' })) {
    // ** default fallback: monotonic, always-safe anchor from the previous page
    let fallback = lastPageStart;
    // ** consider the semantic baseline if it differs from the rejected result
    if (betterCandidate !== result) {
      // ** accept baseline only if it is flow-visible; otherwise ignore it
      const fallbackCandidate = this.shouldSkipFlowElement(betterCandidate, { context: 'findBetterPageStart:fallback' })
        ? null
        : betterCandidate;
      // ** prefer the visible baseline over lastPageStart
      if (fallbackCandidate) {
        fallback = fallbackCandidate;
      }
    }
    // ** replace the invalid (skipped/hidden) result with the selected visible fallback
    result = fallback;
  }

  if (!this._DOM.getElementOffsetParent(result)) {
    // Final guard: if the anchor still has no box, descend to a flow-visible child
    const flowResult = this.resolveFlowBoxElement(result, { prefer: 'first' });
    if (flowResult) {
      result = flowResult;
    }
  }

  _isDebug(this) && console.log({
    interruptedWithUndefined,
    interruptedWithLimit,
    pageStart,
    betterCandidate,
    currentCandidate,
    reachedLeftLimit,
    result,
  });

  _isDebug(this) && console.log('➗ end, return:', result);
  _isDebug(this) && console.groupEnd();

  return result
}

/**
 * Finds where the next page starts for a block that must keep its size
 * (see isNoScaleBlock) and does not fit in the space left on the page.
 *
 * Such a block moves to the next page with at most one element right before
 * it that must not be separated from it, such as a heading or a field label:
 * the last element of a chain of no-hanging elements. The rest of the chain
 * stays. A longer chain would leave less room for the block on the next page,
 * and the block is the content the reader needs to see whole.
 * Wrappers that start with the block move with it.
 *
 * isBestWindow is true when moving gives the block no more room: the block,
 * or the element that would move with it, already starts the current page.
 * Then the block is reduced to fit here.
 *
 * @this {Node}
 * @param {Element} element - the block
 * @param {Element} lastPageStart - the start of the current page
 * @param {Element} root
 * @returns {{ pageStart: Element, isBestWindow: boolean }}
 */
export function findNoScalePageStart(element, lastPageStart, root) {
  const topLimit = lastPageStart ? this.getTop(lastPageStart, root) : 0;
  const parent = this.findFirstChildParentFromPage(element, topLimit, root);
  // * undefined: a wrapper that starts with the block starts the page.
  if (parent === undefined) {
    return { pageStart: element, isBestWindow: true };
  }
  const block = parent || element;
  if (block === lastPageStart || this.isPageStart(block) || this.getTop(block, root) <= topLimit) {
    return { pageStart: block, isBestWindow: true };
  }
  const previous = this.findPreviousNonHangingsFromPage(block, topLimit, root, { maxSteps: 1 });
  // * undefined: the element right before the block that must stay with it
  // * starts the page.
  if (previous === undefined) {
    return { pageStart: block, isBestWindow: true };
  }
  const pageStart = previous || block;
  return {
    pageStart,
    isBestWindow: pageStart === lastPageStart || this.getTop(pageStart, root) <= topLimit,
  };
}

/**
* @relation(PAGINATION-7, scope=function)
*
* INTENTION: Identify a suitable wrapper that may influence page break logic, unless interrupted.
*
* INPUT: Element to start from, top limit (Y), and root container.
*        Traverses upward while element is first child.
*        Stops at page start marker or if position is above limit.
*
* EXPECTED_RESULTS: DOM element, or null if not found, or undefined if interrupted.
*/
/**
 * Finds the topmost parent where `element` is the first child, constrained by a vertical limit.
 *
 * Returns:
 * - {Element}   → found a **new** suitable parent (distinct from input).
 * - {null}      → no suitable parent found; traversal ended normally.
 * - {undefined} → interrupted by isPageStartElement() or crossing the top limit;
 *                 semantic improvement should stop for this direction.
 *
 * *      If we reached PageStart while moving UP the tree -
 * *      we don't need intermediate results,
 * *      (we'll want to ignore the rule for semantic break improvement).
 *
 * @this {Node}
 * @param {Element} element - Start element.
 * @param {number} topLimit - Y threshold; anything above (smaller than) this is out of bounds.
 * @param {Element} root - Pagination root; traversal stops at this boundary.
 * @returns {Element|null|undefined}
 */
export function findFirstChildParentFromPage(element, topLimit, root) {
  _isDebug(this) && console.group('⬆ findFirstChildParentFromPage');
  _isDebug(this) && console.log({element, topLimit, root});

  let firstSuitableParent = null;
  let current = element;
  let interruptedByPageStart = false;

  while (true) {
    const wrapperParent = getFlowParent.call(this, current, 'findFirstChildParentFromPage:parent');

    // * Stop at root boundary: do not climb to or above root.
    if (!wrapperParent || wrapperParent === root) {
      break;
    }

    const firstChild = getFlowFirstChild.call(this, wrapperParent, 'findFirstChildParentFromPage:firstChild');
    if (!firstChild) {
      current = wrapperParent;
      continue;
    }

    if (firstChild !== current) {
      // * First interrupt with end of nesting, with result passed to return.
      _isDebug(this) && console.log('parent is NOT the First Child', { parent: wrapperParent });
      break;
    }

    const flowParent = this.resolveFlowBoxElement(wrapperParent, { prefer: 'first' });
    // wrapperParent is the structural shell we climb through; flowParent owns the layout box we may return.
    if (!flowParent) {
      current = wrapperParent;
      continue;
    }

    if (flowParent === current) {
      // Transparent wrappers (e.g. display:contents) collapse to the same node
      // we are already inspecting. Skip them so the caller always gets a truly
      // new parent candidate instead of looping on the current element, even
      // when several such wrappers are stacked in a row.
      current = wrapperParent;
      continue;
    }

    const parentIsPageStart = this.isPageStart(wrapperParent) || this.isPageStart(flowParent);
    const parentTop = this.getTop(flowParent, root);

    if (parentIsPageStart || parentTop < topLimit) {
      // * Interrupt with limit reached, with resetting the result, using interruptedByPageStart.
      _isDebug(this) && console.warn('🫥 findFirstChildParentFromPage // interruptedByPageStart');
      interruptedByPageStart = true;
      break;
    }

    _isDebug(this) && console.log({ parent: wrapperParent });
    firstSuitableParent = flowParent; // *** return the geometric anchor
    current = wrapperParent;          // *** but move further up the tree through the wrapper
  }

  _isDebug(this) && console.groupEnd('⬆ findFirstChildParentFromPage');
  return interruptedByPageStart ? undefined : firstSuitableParent;
}

/**
* @relation(PAGINATION-8, scope=function)
*
* INTENTION: Locate a safe leftward element for layout anchoring.
*
* INPUT: Current element, vertical Y-limit, and root container.
*        Traverses previous siblings marked as no-hanging.
*        Stops at page start marker or when above limit.
*
* EXPECTED_RESULTS: DOM element, or null if not found, or undefined if interrupted.
*/
/**
 * Finds the previous sibling in flow marked as `no-hanging`, constrained by a vertical limit.
 * Resolves wrappers to flow elements while scanning left.
 *
 * Returns:
 * - {Element}   → found a **new** leftward candidate.
 * - {null}      → none found on this level; traversal ended normally.
 * - {undefined} → interrupted by page start element or crossing the top limit;
 *                 semantic improvement should stop for this direction.
 *
 * *      If we reached PageStart while moving UP the tree -
 * *      we don't need intermediate results,
 * *      (we'll want to ignore the rule for semantic break improvement).
 *
 * @this {Node}
 * @param {Element} element - Current element to scan from.
 * @param {number} topLimit - Y threshold; anything above (smaller than) this is out of bounds.
 * @param {Element} root - Pagination root; used for coordinate calculations.
 * @param {Object} [options]
 * @param {number} [options.maxSteps] - Stop after this many no-hanging siblings.
 *   With 1, returns only the nearest one, which is the last element of the chain.
 * @returns {Element|null|undefined}
 */
export function findPreviousNonHangingsFromPage(element, topLimit, root, { maxSteps = Infinity } = {}) {
  _isDebug(this) && console.group('⬅ findPreviousNonHangingsFromPage');

  let suitableSibling = null;
  let current = element;
  let interruptedByPageStart = false;
  let steps = 0;

  while (true) {
    const prev = getFlowLeftNeighbor.call(this, current, 'findPreviousNonHangingsFromPage:left');

    _isDebug(this) && console.log({ interruptedByPageStart, topLimit, prev, current });

    if (!prev || prev === current) break; // * return last computed

    const semanticPrev = this.isNoHanging(prev) ? prev : this.findNoHangingTail(prev);
    if (!semanticPrev) break;

    let flowPrev = this.resolveFlowBoxElement(semanticPrev, { prefer: 'last' });
    if (!flowPrev) {
      current = semanticPrev;
      continue;
    }
    while (flowPrev && this.shouldSkipFlowElement(flowPrev, { context: 'findPreviousNonHangingsFromPage:flow' })) {
      // ⚗️ keep resolving flow element until it is part of the layout
      flowPrev = this.resolveFlowBoxElement(this._DOM.getLeftNeighbor(flowPrev), { prefer: 'last' });
    }
    if (!flowPrev) {
      current = semanticPrev;
      continue;
    }

    const prevIsPageStart = this.isPageStart(semanticPrev) || this.isPageStart(flowPrev);
    const prevTop = this.getTop(flowPrev, root);

    if (prevIsPageStart || prevTop < topLimit) {
      interruptedByPageStart = true;
      break;
    }

    // * isNoHanging(prev) && !isPageStartElement(prev)
    // * I'm looking at the previous element:
    suitableSibling = semanticPrev;
    current = semanticPrev;
    steps += 1;
    if (steps >= maxSteps) break;
  }

  const res = interruptedByPageStart ? undefined : suitableSibling;
  _isDebug(this) && console.log('%cres', 'color:orange;background:cyan;font-weight:bold', res)

  _isDebug(this) && console.groupEnd('⬅ findPreviousNonHangingsFromPage');
  return res;
}

// ***
// * Structural utilities used as internal building blocks for page break logic.
// * These functions assist higher-level page break algorithms by walking the DOM tree.

/**
 * @relation(PAGINATION-3, scope=function)
 *
 * INTENTION: Identify the outermost block where the current element is the leading child,
 *            to inform layout decisions such as merging or page-breaking.
 *
 * INPUT: A DOM element and a root boundary element.
 *        Ascends while the current element is the first child of its parent.
 *        Stops if the parent equals root or breaks the condition.
 *
 * EXPECTED_RESULTS: Returns the highest such parent element if found;
 *                   otherwise returns null.
 */
/**
 * Ascends the DOM to find the nearest parent where the element is the first child.
 *
 * @this {Node}
 * @param {Element} element - Start element.
 * @param {Element} rootElement - Root boundary for traversal.
 * @returns {Element|null} - Highest such parent, or null if none.
 */
export function findFirstChildParent(element, rootElement) {
  let parent = getFlowParent.call(this, element, 'findFirstChildParent:parent');
  let firstSuitableParent = null;

  while (parent && parent !== rootElement) {
    const firstChild = getFlowFirstChild.call(this, parent, 'findFirstChildParent:firstChild');
    if (!firstChild) {
      parent = getFlowParent.call(this, parent, 'findFirstChildParent:parent');
      continue;
    }

    if (element === firstChild) {
      firstSuitableParent = parent;
      element = parent;
      parent = getFlowParent.call(this, element, 'findFirstChildParent:parent');
    } else {
      return firstSuitableParent;
    }
  }

  return firstSuitableParent;
}

/**
*
* @relation(PAGINATION-5, scope=function)
*
* INTENTION: Identify the outermost block where the current element is the trailing child,
*            to inform layout decisions such as avoiding orphaned elements or improving grouping.
*
* INPUT: A DOM element and a root boundary element.
*        Ascends while the current element is the last child of its parent.
*        Stops if the parent equals root or breaks the condition.
*
* EXPECTED_RESULTS: Returns the highest such parent element if found;
*                   otherwise returns null.
*/
/**
 * Ascends the DOM to find the nearest parent where the element is the last child.
 *
 * @this {Node}
 * @param {Element} element - Start element.
 * @param {Element} rootElement - Root boundary for traversal.
 * @returns {Element|null} - Highest such parent, or null if none.
 */
export function findLastChildParent(element, rootElement, { noHanging = false } = {}) {
  let parent = getFlowParent.call(this, element, 'findLastChildParent:parent');
  let lastSuitableParent = null;

  while (parent && parent !== rootElement) {
    const lastChild = getFlowLastChild.call(this, parent, 'findLastChildParent:lastChild');
    if (!lastChild) {
      parent = getFlowParent.call(this, parent, 'findLastChildParent:parent');
      continue;
    }

    if (element === lastChild && !(noHanging && !passesNoHangingToParent.call(this, element))) {
      lastSuitableParent = parent;
      element = parent;
      parent = getFlowParent.call(this, element, 'findLastChildParent:parent');
    } else {
      return lastSuitableParent;
    }
  }

  return lastSuitableParent;
}

// NO-HANGING INSIDE TEXT
// * A no-hanging element introduces what follows it. An inline element is
// * a part of a line: it can be a label at the start of a paragraph, a word
// * in it, or its last words. Only when it is all the content of its parent
// * does it speak for the whole parent, as a title in bold does.

function passesNoHangingToParent(element) {
  if (this.hasSignificantTrailingText(element)) return false;
  return !isInline.call(this, element) || this.hasNoSignificantSiblingNodes(element);
}

function isInline(element) {
  return this._DOM.getComputedStyle(element).display.startsWith('inline');
}

// * The mark is kept in memory and gets an attribute only in the markup debug
// * mode, so the elements that hold a no-hanging one are noted apart.
const holdersOfNoHanging = new WeakSet();

/** @this {Node} */
export function noteNoHangingInside(element) {
  for (let el = element.parentElement; el && !holdersOfNoHanging.has(el); el = el.parentElement) {
    holdersOfNoHanging.add(el);
  }
}

export function holdsNoHanging(element) {
  return holdersOfNoHanging.has(element);
}

/**
 * The end of a text block that must go on with the content after it: the
 * block ends with an inline no-hanging element that stands after other text.
 * Returns the last group of lines of the block (the block itself when it is
 * too short to be split), with the no-hanging mark, or null.
 *
 * @this {Node}
 */
export function findNoHangingTail(element) {
  const block = this.findBlockEndingWithNoHanging(element);
  if (!block) return null;

  // * A group of lines of a split paragraph is already the last piece.
  const isGroup = this.hasMark(block.parentElement, 'split');
  const groups = isGroup ? [] : this._paragraph.split(block);
  const tail = groups.length ? groups[groups.length - 1] : block;
  this.markNoHanging(tail);
  return tail;
}

/**
 * The text block at the end of the element that ends with an inline
 * no-hanging element standing after other text, or null.
 *
 * @this {Node}
 */
export function findBlockEndingWithNoHanging(element) {
  if (!this.holdsNoHanging(element)) return null;

  let block = element;
  let current = element;
  while (true) {
    const display = this._DOM.getComputedStyle(block).display;
    if (!['block', 'list-item', 'flow-root', 'table-cell'].includes(display)) return null;

    const last = this.getFlowLastChild(current);
    if (!last || this.hasSignificantTrailingText(last)) return null;

    current = last;
    if (!isInline.call(this, last)) {
      block = last;
    } else if (this.isNoHanging(last)) {
      return block;
    }
  }
}

/**
 * The table cell that ends with the element: no text and no element follows
 * it inside the cell. Or null.
 *
 * @this {Node}
 */
export function findCellEndingWith(element, rootElement) {
  // * Cheap exit first: most elements stand in no cell at all.
  let cell = element;
  while (cell && cell !== rootElement && this._DOM.getComputedStyle(cell).display !== 'table-cell') {
    cell = this._DOM.getParentNode(cell);
  }
  if (!cell || cell === rootElement) return null;

  let current = element;
  while (current && current !== rootElement) {
    if (this._DOM.getComputedStyle(current).display === 'table-cell') return current;
    if (this.hasSignificantTrailingText(current)) return null;
    const parent = getFlowParent.call(this, current, 'findCellEndingWith:parent');
    if (!parent || getFlowLastChild.call(this, parent, 'findCellEndingWith:lastChild') !== current) {
      return null;
    }
    current = parent;
  }
  return null;
}

// GET SERVICE ELEMENTS

/**
 * Whether the element is inside a row of a table or a grid: in a cell of
 * a table, or in an item of a grid, up to root. The rows and the sections
 * of a table (TR, TBODY, THEAD, TFOOT, CAPTION) count as its inside too:
 * a page break is searched for a better place by climbing from the element
 * to the parents that it starts or ends (findBetterForcedPageStarter,
 * findLastChildParent), and from a cell the climb may stop at a row or at
 * a section, when it is not the first or the last one in the table. A break
 * there would be a break between the rows inside the table. Only a climb
 * up to the TABLE itself takes the break out of the table.
 *
 * A forced page break there is not followed, neither by the layout of the
 * pages nor by the cut of a row. A forced page break is a break of the flow
 * of the page, not a break of a structure of several columns: a row is cut
 * in all its columns at once, and a break in one column has no place in the
 * others, while breaks in several columns may not match. So the meaning of
 * the break is lost in a row, and a cut of a row that agrees with all the
 * breaks of its columns would need too much complexity.
 * See docs/UNSUPPORTED.md.
 *
 * @this {Node}
 * @param {Element} element
 * @param {Element} root - where to stop
 * @returns {boolean}
 */
export function isInsideTableOrGridRow(element, root) {
  let current = element;
  while (current && current !== root) {
    const parent = this._DOM.getParentNode(current);
    if (!parent || parent === root) return false;
    const tag = this._DOM.getElementTagName(current);
    if (tag === 'TD' || tag === 'TH') return true;
    // * A row or a section of a table: the element is inside the table.
    if (this.isTableNode(parent)) return true;
    if (parent instanceof HTMLElement && this.isGrid(parent)) return true;
    current = parent;
  }
  return false;
}

/**
 * @relation(PAGINATION-6, scope=function)
 *
 * INTENTION: Locate explicit user-defined page break markers inside a container element.
 *
 * INPUT: A DOM element to search inside. Uses a predefined selector to find break markers.
 *
 * EXPECTED_RESULTS: Array of matching elements (or empty).
 */
/**
 * Returns all forced page-break markers inside the given element.
 *
 * @this {Node}
 * @param {Element} element - Container to search within.
 * @returns {Element[]} - Array of matched elements (may be empty).
 */
export function findAllForcedPageBreakInside(element) {
  return this._DOM.getAll(withLegacySelector(this._selector.printForcedPageBreak), element);
}

function getFlowParent(element, context) {
  let parent = this._DOM.getParentNode(element);
  while (parent && this.shouldSkipFlowElement(parent, { context })) {
    // ⚗️ skip non-flow parents while moving upward
    parent = this._DOM.getParentNode(parent);
  }
  return parent;
}

function getFlowFirstChild(parent, context) {
  let child = this._DOM.getFirstElementChild(parent);
  while (child && this.shouldSkipFlowElement(child, { context })) {
    // ⚗️ advance to the first child that participates in the flow
    child = this._DOM.getRightNeighbor(child);
  }
  return child;
}

function getFlowLastChild(parent, context) {
  let child = this._DOM.getLastElementChild(parent);
  while (child && this.shouldSkipFlowElement(child, { context })) {
    // ⚗️ shift left until the last child contributes to layout
    child = this._DOM.getLeftNeighbor(child);
  }
  return child;
}

function getFlowLeftNeighbor(element, context) {
  let sibling = this._DOM.getLeftNeighbor(element);
  while (sibling && this.shouldSkipFlowElement(sibling, { context })) {
    // ⚗️ filter out hidden wrappers on the left side
    sibling = this._DOM.getLeftNeighbor(sibling);
  }
  return sibling;
}
