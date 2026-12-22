// 🔪 slicers

import { debugFor } from '../utils/debugFor.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';
const _isDebug = debugFor('slicers');

// * The cells that are split into parts and kept whole, already reported as
// * an issue of the layout: the plan of a row is made several times, and the
// * user is told once about each cell (see splitCell in getSplitPointsPerCells).
const reportedCellsSplitIntoParts = new WeakSet();

/**
 * Find split points inside rootNode content.
 *
 * Walks through rootNode's children recursively (including nested).
 * Returns elements where content should be split.
 * Split points are later used by slicing functions.
 *
 * @param {Node} rootNode - The container node (e.g., TD).
 * @param {Element[]} children - Children of rootNode (direct, but may descend recursively).
 * @param {number} firstPartHeight - Available height for the first part.
 * @param {number} fullPageHeight - Available height for full page parts.
 * @param {Element[]} points - Collected split points.
 * @param {Object} [firstPartBlocker] - Filled when the first part is empty
 *   because an element that cannot be split does not fit in it:
 *   `element` is that element, `overflow` is how far its bottom goes
 *   past the first part, in pixels.
 * @param {boolean} [isNested] - The call is made by getSplitPoints itself, for
 *   the children of an element of the same rootNode (see the styles of
 *   rootNode below).
 * @param {number} [rootEndExtra] - The height below the content of rootNode
 *   that only the part where the content ends has: the bottom padding,
 *   border and margin of a cell, which the cuts of the row take away (see
 *   markSliceCutsInRows). The end of the content is checked with it, so the
 *   room of the other parts does not keep it (see getSplitPointsPerCells).
 * @param {number} [rootContentTop] - Where the content of rootNode starts
 *   (see the positions below): given by the first call to the nested ones,
 *   and by a caller that has measured it (see getSplitPointsPerCells).
 * @param {Object[]} [reductions] - Collects the planned reductions of blocks
 *   that are treated like images and do not fit in the rest of a part
 *   (see planMiddleBlockReduction): `{ target, reducedHeight }`.
 *   Nothing is reduced here; the caller applies them if it cuts by these points.
 * @param {number} [lastPartIndex] - The number of the part (0 is the first
 *   one) that is planned as the last part of the row, and has more room
 *   than the parts before it (lastPartExtra). By default, none.
 * @param {number} [lastPartExtra] - How much more room that part has: the
 *   last part of a table has no signpost below it. Every element of that
 *   part gets this room, not only the end of the content
 *   (see planLastPartOfRow in getSplitPointsPerCells).
 * LEGACY(part-edges): rooms, an object filled by the first call when the
 *   points are found, in the coordinates of the positions below: `bottoms`
 *   held the bottom of the room of each part (of part 0, then of the part
 *   that starts at each point), and `contentEnd` where the content of
 *   rootNode ends, with the height below it (rootEndExtra). With them the
 *   caller checked whether the last part fits in the part before it (see
 *   dropLastCutIfRowEndFits). No caller asks for it now: the last part is
 *   planned with its room (lastPartIndex, lastPartExtra).
 * @param {number} [startsPartHeight] - The room of the content of rootNode
 *   in a part that starts with it, on a new page: the room an element that
 *   starts rootNode gets when it moves there whole. A table or a grid that
 *   is split by its own splitter and does not fit its first part moves
 *   whole, and it needs this room to size its parts (see firstFullPageHeight
 *   in getSplitChildren). By default, fullPageHeight.
 * @param {Object} [nestedSplit] - How an element inside rootNode that is
 *   split by its own splitter into parts next to it (a table, a grid, see
 *   isSplitIntoParts) is treated. Such a splitter writes the page: it makes
 *   the parts. So while a row is only planned, it is not called
 *   (see the nested elements in getSplitPointsPerCells):
 *   - with `planOnly`, the element is not split. It is walked as a list of
 *     its rows (the rows of a table, the items of a grid), each of them a
 *     block that is not split, and they are collected in `blocks`.
 *     `found` is set when such an element had to be split;
 *   - otherwise the element is split, and its parts are collected in
 *     `done`: a later plan of the same row places them as blocks and does
 *     not split them again.
 *   Without it, the element is split, as in the main flow.
 * @returns {Element[]|null[]} - Array of elements marking split points (can include null).
 *
 * @this {Node}
 */
export function getSplitPoints({
  rootNode,
  rootComputedStyle,
  children,
  firstPartHeight,
  fullPageHeight,
  firstChild,
  firstPartBlocker,
  reductions,
  isNested = false,
  rootContentTop,
  rootEndExtra = 0,
  lastPartIndex = -1,
  lastPartExtra = 0,
  // LEGACY(part-edges): rooms,
  startsPartHeight = fullPageHeight,
  nestedSplit,

  points = [],
}) {

  if (!children.length) {
    _isDebug(this) && console.log('🧶 [getSplitPoints] %c has no children, early returns []', 'font-weight:bold', {rootNode});
    return []
  }

  // * We need to cache the firstChild of the root node,
  // * because when we descend into the children and enter recursion,
  // * we cannot access the points.push(null) branch because the
  // * knowledge about the firstChild of the root is lost.

  // * point: the page start found for the element, when the caller has already found it.
  const registerPoint = (element, point = this.findBetterPageStart(
    element,
    points.at(-1),
    rootNode,
  )) => {

    // * If we try to register the first element as a new page: `point === children[0]`,
    // * it is a something big that does not fit in first (short) tail part.
    // ? remove this statement!
    // // And this candidate should not be an only child. So there is at least one more (children[1]).
    // ! remove this '&& children[1]' from condition!
    // FIXME (need be tested).
    if (!points.length && point === firstChild) { // && children[1]
      _isDebug(this) && console.log('%c !points.length && point === children[0] && children[1]', 'color:red');
      _isDebug(this) && console.log('%c 🅾️ push(null) in registerPoint()', 'color:red');
      points.push(null)
      // 🤖 Early abort: null means "empty first slice" — no need to keep scanning.
      //     Caller can immediately trigger the second pass with full-page window.
      return true;
    } else {
      _isDebug(this) && console.log('%c 🧼🧼🧼🧼 push(point) in registerPoint()', 'color:violet', {point, points, firstChild}, points.length);
      points.push(point)
      return false;
    }

    // TODO: Perhaps 👆 `point === children[0]` means 'multiple shell'-case.
    // ? And we tried to make the break deeper, but findBetterPageStart brought us back to the top.
    // ? Although findBetterPageStart can handle such situations, we should test it more thoroughly.
  }

  _isDebug(this) && console.group('🧶 getSplitPoints'); // Collapsed
  _isDebug(this) && console.log('points.length', points.length);

  const _rootComputedStyle = rootComputedStyle
    ? rootComputedStyle
    : this._DOM.getComputedStyle(rootNode);

  // 🤖 Cache normalized metrics to avoid repeated DOM layout measurements while scanning children.
  const metricsCache = new WeakMap();
  const getMetricsBag = (element) => {
    let bag = metricsCache.get(element);
    if (!bag) {
      bag = Object.create(null);
      metricsCache.set(element, bag);
    }
    return bag;
  };
  // * The positions are counted from the top of the content of rootNode
  // * (contentTop, see the comment on normalization below).
  const getNormalizedTopCached = (element) => {
    if (!element) return NaN;
    const bag = getMetricsBag(element);
    if (!('top' in bag)) {
      bag.top = this.getTop(element, rootNode) - contentTop;
    }
    return bag.top;
  };
  const getNormalizedBottomWithMarginCached = (element) => {
    if (!element) return NaN;
    const bag = getMetricsBag(element);
    if (!('bottomWithMargin' in bag)) {
      bag.bottomWithMargin = this.getBottomWithCollapsedMargin(element, rootNode) - contentTop;
    }
    return bag.bottomWithMargin;
  };
  // * The heights are exact, as the positions are (see getHeight): they are
  // * added to the positions and compared with the bottom of the part.
  const getHeightCached = (element) => {
    if (!element) return 0;
    const bag = getMetricsBag(element);
    if (!('height' in bag)) {
      bag.height = this.getHeight(element);
    }
    return bag.height;
  };

  // * (1)
  // * The cell is not made positioned: getTop measures the positions as
  // * differences of getBoundingClientRect, which do not depend on the
  // * offset parent (see setMeasurementAlignment). When the positions were
  // * sums of offsetTop, the cell had to be the offset parent of its content.
  // * (2)
  // * We need to take row tops from top to bottom, so we need a vertical alignment.
  // * (3)
  // * The styles are set and taken back by the first call only, for the whole
  // * scan of rootNode. A nested call (for the children of an element) finds
  // * them set and leaves them, but on its way out it would take them back,
  // * as the attributes of the original values are there, and the rest of the
  // * scan would measure the cell with its own vertical alignment: in a cell
  // * aligned to the middle, the content would stand lower than it is measured.
  !isNested && this.setMeasurementAlignment(true, rootNode, _rootComputedStyle);
  // * Measured once, with the alignment above, by the first call, unless the
  // * caller has measured it already with the shells of the cells (see
  // * getTableRowShellHeights): then it is given as rootContentTop, and the
  // * probe and its layout are saved.
  const contentTop = isNested || Number.isFinite(rootContentTop)
    ? rootContentTop
    : this.getContentTop(rootNode);

  // 🤖 Guarantee cleanup for temporary layout mutations even on early exits.
  let finalized = false;
  const finalize = () => {
    if (finalized) {
      return points;
    }
    finalized = true;
    _isDebug(this) && console.groupEnd(`walking through ${children.length} children`);
    // LEGACY(part-edges): the rooms for dropLastCutIfRowEndFits, which is
    // not called now (see the rooms note above).
    // // * Measured before the alignment of rootNode is taken back, as all the
    // // * positions here. The room of each part ends where the loop below puts
    // // * its floater.
    // if (rooms && !isNested) {
    //   rooms.bottoms = [
    //     firstPartHeight + extraRoomOfPart(0),
    //     ...points.map((point, index) => (point ? getNormalizedTopCached(point) : 0) + fullPageHeight + extraRoomOfPart(index + 1)),
    //   ];
    //   rooms.contentEnd = getNormalizedBottomWithMarginCached(children.at(-1)) + rootEndExtra;
    // }
    // *** need to revert back to the original positioning & vertical align of the rootNode:
    !isNested && this.setMeasurementAlignment(false, rootNode, rootComputedStyle);
    _isDebug(this) && console.groupEnd(`getSplitPoints`);
    return points;
  };

  // * The room a part has more than the others: only the part planned as
  // * the last part of the row (see lastPartIndex).
  const extraRoomOfPart = (index) => (index === lastPartIndex ? lastPartExtra : 0);

  // ⚠️ Normalizing the positions relative to TD.
  //
  // The positions are counted from the top of the content of the cell:
  // getTop counts from the top of the box of the cell, so the height above
  // the content, its top padding and its top border (or its share of
  // a collapsed border), is taken off (contentTop, see getContentTop).
  // The available height for the content is the room of the row less all
  // that the cell takes besides its content, above and below it (the
  // shells, see getTableRowShellHeights). Counted from the box of the cell,
  // the height above the content would be taken twice in the first part.
  // contentTop is measured, not read from the styles: a cell takes half of
  // a collapsed border, and the border that wins may be another one.
  //
  // The note below was written when the positions were sums of offsetTop,
  // which count from inside the border of the cell, and only the padding
  // was taken off:
  //
  // The available height (firstPartHeight / fullPageHeight) for TD content
  // is already calculated without TD's padding-top.
  // However, element.offsetTop inside TD starts from padding-top.
  //
  // If we directly use offsetTop (which starts from padding-top) to check
  // whether the element fits into the allowed space, we will accidentally
  // count padding-top twice:
  //  - Once when we reduced the available height by TD's padding-top.
  //  - Again because offsetTop inside TD starts after TD's padding-top.
  //
  // As a result, the actual usable space would appear smaller than it is
  // by the value of padding-top.
  //
  // To avoid this, we subtract padding-top from offsetTop.
  // This normalization is specific to this TD context.

  _isDebug(this) && console.group(`walking through ${children.length} children`, children); // Collapsed

  for (let i = 0; i < children.length; i++) {

    let floater; // * floater: bottom boundary (in rootNode coordinates) for the current slice.
    // * partTop (below): the top of the current slice, floater - capacity.
    let capacity; // * capacity: vertical height budget for the current slice’s content.
    if (points.length === 0) { // * empty array => process first slice
      floater = firstPartHeight;

      // TODO: Not implemented: when we calculate the height of the first slice, but for the entire page.
      // `firstPartHeight is calculated minus the top and bottom signpostHeight.
      //  But for the first slice, it is sufficient to subtract only the bottom signpostHeight.
      // ! Simple correction doesn't work here:
      // capacity = fullPageHeight + 24;

      capacity = firstPartHeight;
    } else if (points.at(-1) === null) { // * case with empty first slice
      floater = fullPageHeight;
      capacity = fullPageHeight;
    } else {
      // ⚠️ See comment above about normalization.
      const anchorTop = getNormalizedTopCached(points.at(-1));
      if (!Number.isFinite(anchorTop)) {
        _isDebug(this) && console.warn('🛑 [getSplitPoints] non-finite anchorTop — aborting slice computation', {
          anchor: points.at(-1),
          anchorTop,
          fullPageHeight,
        });
        return finalize();
      }
      floater = anchorTop + fullPageHeight;
      capacity = fullPageHeight;
    }
    // * The part planned as the last part of the row has more room, for all
    // * of its elements (see lastPartIndex). The number of the current part
    // * is the number of the points before it.
    floater += extraRoomOfPart(points.length);
    capacity += extraRoomOfPart(points.length);

    const currentElement = children[i];
    const previousElement = children[i - 1];
    const nextElement = children[i + 1];

    _isDebug(this) && console.log({currentElement, previousElement, nextElement});

    // ⚠️ See comment above about normalization.
    let nextElementTop;
    let isNextElementTopFinite = false;
    if (nextElement) {
      nextElementTop = getNormalizedTopCached(nextElement);
      if (Number.isFinite(nextElementTop)) {
        isNextElementTopFinite = true;
      } else {
        // 🤖 Treat unmeasurable next-element top as an overflow candidate.
        _isDebug(this) && console.warn('[getSplitPoints] nextElementTop is not finite', { nextElement, nextElementTop });
      }
    }


    // * A forced page break in a cell of a row is not followed: a row is cut
    // * in all its columns at once (see isInsideTableOrGridRow in
    // * pagebreaks.js). The marker has no height, so it is passed over. The
    // * layout of the pages does not follow it either.
    if (this.isForcedPageBreak(currentElement)) {
      _isDebug(this) && console.log('[getSplitPoints] a forced page break in a row is not followed', currentElement);
      continue;
    }
    // LEGACY(page-break-in-row): the marker was a split point of its cell, but
    // only when the row was cut anyway, and the layout of the pages followed
    // it too, which left an empty page.
    // if (this.isForcedPageBreak(currentElement)) {
    //   //register
    //   const forcedBreakPushedNull = registerPoint(currentElement);
    //
    //   // TODO #ForcedPageBreak
    //   // TODO MAKE IT VERY BIG
    //   _isDebug(this) && console.warn(
    //     '🍎', [currentElement], 'isForcedPageBreak'
    //   );
    //   // 🤖 Case: Forced Page Break — `pushedNull` here means the break sits on the very first child, so the tail slice would be empty.
    //   // 🤖 Geometrically: we must abandon the short window and switch to the full-page pass so the next page can start correctly.
    //   if (forcedBreakPushedNull) {
    //     return finalize();
    //   }
    //   continue;
    // }

    let shouldSplitCurrent = false;
    let currentElementBottom;
    // * The bottom that went past the floater and made us split the current element.
    let overflowingBottom;
    // * The height below the content that overflowingBottom holds, where the
    // * content of the root ends (rootEndExtra), or 0.
    let overflowingEndExtra = 0;

    if (nextElement && isNextElementTopFinite && nextElementTop <= floater) {
      currentElementBottom = getNormalizedBottomWithMarginCached(currentElement); // ⚠️ See comment above about normalization.

      if (currentElementBottom <= floater) {
        // * CurrentElement does fit in the remaining space on the page.
        _isDebug(this) && console.log('[getSplitPoints]', i,
          `current fits tail window: nextTop ${nextElementTop} <= ${floater}, currentBottom ${currentElementBottom} <= ${floater}`,
        );
        // * go to next index
        continue;
      }

      // 🤖 nextElement stays within the floater, but currentElement itself overflows — treat as split case.
      _isDebug(this) && console.log('[getSplitPoints] nextTop <= floater but currentBottom overflow', {
        currentElement,
        currentElementBottom,
        floater,
        nextElement,
        nextElementTop,
      });
      shouldSplitCurrent = true;
      overflowingBottom = currentElementBottom;
    }

    if (!shouldSplitCurrent && nextElement && (!isNextElementTopFinite || nextElementTop > floater)) {
      // * Next element will definitely be on the next page.
      // * And the CurrentElement? It's not clear yet. Let's check its bottom.
      _isDebug(this) && console.log('[getSplitPoints]',
        `next overtook the floater : (nextElementTop) ${nextElementTop} > ${floater}`, {currentElement},
        "does current overflow? let's check.",
        { isNextElementTopFinite }
      );

      if (this.isSVG(currentElement) || this.isIMG(currentElement)) {
        // TODO needs testing
        _isDebug(this) && console.log('%cIMAGE', 'color:red;text-weight:bold')
      }

      // * If the current element fits, it is the last one of this part.
      // * The cut removes the bottom margin of the last element of a part
      // * (see normalizeContentCuts), so the margin does not need space here.
      // * Its padding and border are counted: the element ends in this part,
      // * so they stay.
      // ⚠️ See comment above about normalization.
      currentElementBottom = getNormalizedTopCached(currentElement) + getHeightCached(currentElement);

      if (currentElementBottom <= floater) {
        if (isNextElementTopFinite) {
          // * CurrentElement does fit in the remaining space on the page.
          _isDebug(this) && console.log('[getSplitPoints]',
            `current fits: (currentElementBottom) ${currentElementBottom} <= ${floater}, 🍎 register nextElement as Point.`, {currentElement, nextElement});

          const pushedNull = registerPoint(nextElement);
          // 🤖 Case: Next Element Overflow — if we get `pushedNull`, findBetterPageStart slid back to the first child, signalling the tail cannot host any content.
          // 🤖 Geometrically this means "start of next page" coincides with page top, so we abort and let the fallback recalc with full height.
          if (pushedNull) {
            _isDebug(this) && console.log('%cNULL CASE, return', 'color:red;text-weight:bold');
            return finalize();
          }
          // * go to next index
          continue;
        }

        // 🤖 Unable to measure the next element; keep scanning without splitting.
        _isDebug(this) && console.log('[getSplitPoints] nextElementTop not finite and current fits tail window', {
          currentElementBottom,
          floater,
          nextElement,
        });
      } else {
        // *** currentElementBottom > floater
        // * CurrentElement does NOT fit in the remaining space on the page.
        _isDebug(this) && console.log(
          `🔪🥒 try to split overflowing current: (currentElementBottom > ) ${currentElementBottom} > ${floater}`, {currentElement},
        );

        shouldSplitCurrent = true;
        overflowingBottom = currentElementBottom;
      }
    }

    if (!nextElement) {
      _isDebug(this) && console.log('%c[getSplitPoints] !nextElement', 'color:red');
      // * I am my parent's only child, and even if my bottom fits on the page,
      // * I will have to merge with the bottom edges of my parent,
      // * who we already know does not fit (which is why we are here).
      // * That's why I'm immediately going into a branch of splitting here.

      _isDebug(this) && console.log('%c[getSplitPoints] * Try to split it. 🔪🥒', 'color:blue');
      currentElementBottom = currentElementBottom ?? getNormalizedBottomWithMarginCached(currentElement); // ⚠️ See comment above about normalization.

      // * The bottom edges of the ancestors that end with this element
      // * (their bottom padding and border) are right below it, in this part
      // * too: the container is the highest ancestor that ends with it (see
      // * findContainerEndingWith).
      const containerElement = findContainerEndingWith.call(this, currentElement, rootNode);

      // * When nothing in the root follows the container, the content of the
      // * root ends here, and the part that holds it also holds what is below
      // * the content only there (rootEndExtra), and the bottom margin of the
      // * container. When something follows it, the part that ends with the
      // * container does not keep its bottom margin (see normalizeContentCuts),
      // * so the container is measured without it, as a current element that
      // * is followed by the next one (see the branch above).
      // * A container with display: contents has no box, and its bottom is
      // * not a number: then the bottom of the current element is the
      // * lowest bottom known here.
      const isEndOfContent = containerElement.parentElement === rootNode
        && !this._DOM.getRightNeighbor(containerElement);
      const measuredContainerBottom = containerElement === currentElement
        ? currentElementBottom
        : isEndOfContent
          ? getNormalizedBottomWithMarginCached(containerElement) // ⚠️ See comment above about normalization.
          : getNormalizedTopCached(containerElement) + getHeightCached(containerElement);
      const containerBottom = (Number.isFinite(measuredContainerBottom) ? measuredContainerBottom : currentElementBottom)
        + (isEndOfContent ? rootEndExtra : 0);
      if (containerBottom <= floater) {
        _isDebug(this) && console.log('%c 🍕 [getSplitPoints] !nextElement branch fits with container shell', 'color:violet', {
          currentElementBottom,
          containerBottom,
          floater,
          containerElement,
        });
        // 🤖 Последний ребёнок (вместе с оболочкой) помещается целиком: оставляем как есть.
        continue;
      }

      // * Try to split it. 🔪🥒.  🍉
      shouldSplitCurrent = true;
      overflowingBottom = containerBottom;
      overflowingEndExtra = isEndOfContent ? rootEndExtra : 0;
    }


    // 🤖 Non-finite nextElementTop is already captured above; keep evaluating current overflow state here.

    if (!shouldSplitCurrent) {
      continue;
    }

    // * Try to split it. 🔪🥒.  🍉


    let localPoints = [];

    // TODO: The code below requires further refinement.

    // * An atomic element (for example, an image in its wrapper) is placed
    // * whole, as in the main flow of the page: it is not split, so its
    // * children are not walked (see getAtomicType).
    // * An element that is split by its own splitter (a table, a grid, a PRE)
    // * starts in the current part, so its first part gets the window of
    // * this part: the floater, which is the bottom of the first part of the
    // * root only while no point is found. A splitter measures the top of the
    // * element from the box of the root (getTop), and the floater is counted
    // * from the top of the content of the root, so contentTop is added back.
    // * A nested element that is split into parts is split only when the
    // * row is cut, not while it is planned (see nestedSplit above).
    // * In the plan, a nested table moves whole to the next part when it
    // * cannot keep its first row in this one: a part of a table that does
    // * not end it has a signpost below it, and the plan, which walks the rows
    // * as blocks, does not count it (see the nested elements in
    // * getSplitPointsPerCells). Without this, the plan could find that the
    // * table starts here while its splitter then moves it: the row would go
    // * to a new page after the elements in the other cells were already
    // * split for this window.
    // * When the first row does not fit with the signpost, but its smallest
    // * piece does, the splitter of the table cuts the row and starts the
    // * table here: the plan does the same, with the next part at the second
    // * row (the rows are blocks in the plan, so it cannot cut the first one).
    const nestedTableStart = nestedSplit?.planOnly && points.at(-1) !== currentElement
      ? planNestedTableStart.call(this, currentElement, getNormalizedTopCached, getNormalizedBottomWithMarginCached, floater)
      : null;
    if (nestedTableStart?.movesWhole) {
      _isDebug(this) && console.log('[getSplitPoints] the nested table moves to the next part in the plan', currentElement);
      if (registerPoint(currentElement)) {
        return finalize();
      }
    } else if (nestedTableStart?.nextPartAt) {
      _isDebug(this) && console.log('[getSplitPoints] the nested table starts with a piece of its first row in the plan', currentElement);
      registerPoint(nestedTableStart.nextPartAt);
    }
    // LEGACY(nested-first-row-piece): the table moved whole whenever its first
    // row and the signpost did not fit, also when the splitter could cut the
    // row and start the table here:
    // if (nestedSplit?.planOnly && points.at(-1) !== currentElement
    //   && nestedTableMovesWhole.call(this, currentElement, getNormalizedBottomWithMarginCached, floater)) {
    //   if (registerPoint(currentElement)) return finalize();
    // }

    // * An element that starts rootNode and moves whole to its next part
    // * leaves the first part of rootNode empty, so rootNode starts a part on
    // * a new page (see registerPoint): the element gets the room of such
    // * a part (startsPartHeight), not the room of a part where rootNode goes
    // * on. In a cell of a row they differ by what is above the content of
    // * the cell, such as its top padding.
    const nestedFirstFullPageHeight = !points.length
      && this.isSplitIntoParts(currentElement)
      && this.findBetterPageStart(currentElement, points.at(-1), rootNode) === firstChild
      ? startsPartHeight
      : undefined;
    const currentElementChildren = this.getAtomicType(currentElement)
      ? []
      : getNestedSplitChildren.call(this, currentElement, nestedSplit)
        ?? this.getSplitChildren(currentElement, floater + contentTop, fullPageHeight, rootNode, { firstFullPageHeight: nestedFirstFullPageHeight });
    // LEGACY(nested-first-room): an element that moved whole sized its first
    // part for the room of a part where rootNode goes on.
    // : this.getSplitChildren(currentElement, floater + contentTop, fullPageHeight, rootNode);
    if (nestedSplit?.done && this.isSplitIntoParts(currentElement)) {
      currentElementChildren.forEach(part => nestedSplit.done.add(part));
    }
    // LEGACY(nested-window): the window of the first part of the root, for
    // an element in any part, and counted from the top of the content.
    // : this.getSplitChildren(currentElement, firstPartHeight, fullPageHeight, rootNode);

    // * Parse children:
    if (currentElementChildren.length) {

      // * Process children if exist:
      // 🤖 Intentional: we pass the SAME `points` array into recursion.
      //     This accumulates split markers for the whole TD content and
      //     allows checks like `localPoints.length === 0` to mean
      //     "we are still in the first slice (tail window) of this TD".
      //     Do NOT replace with a new array — first-slice semantics would break.
      localPoints = getSplitPoints.call(this, {
        rootNode,
        rootComputedStyle: _rootComputedStyle,
        children: currentElementChildren,
        firstPartHeight,
        fullPageHeight,
        firstChild,
        firstPartBlocker,
        reductions,
        isNested: true,
        rootContentTop: contentTop,
        rootEndExtra,
        lastPartIndex,
        lastPartExtra,
        startsPartHeight,
        nestedSplit,

        points,
      });

      // * The children found that the first part is empty (the null sentinel)
      // * and stopped: the caller runs the second pass. Stop here too,
      // * so that no points are added after the sentinel.
      if (points.length === 1 && points[0] === null) {
        return finalize();
      }

      // *** END of 'has children'

      if (localPoints.length === 0) {
        // 🤖 Case: current element (with children) did not produce inner split points
        //     in the first slice. This is the "tail window" scenario.
        //     We use `room = max(firstPartHeight, fullPageHeight)` here ON PURPOSE:
        //       - The first part can be as large as, or even larger than, a full page
        //         (e.g., no top signpost deducted for the first part), so `room` is the
        //         maximum admissible height for a non‑breakable element in the first slice.
        //       - The action (move to next page vs. scale) is STILL deferred to the
        //         row/table layer to maintain strict geometry; slicers only classify.
        const room = Math.max(firstPartHeight, fullPageHeight);

        const currentElementHeight = getHeightCached(currentElement);
        const isUnbreakableOversized =
          currentElementHeight > room &&
          (
            !localPoints.length ||
            (localPoints.length === 1 && localPoints[0] === null)
          );

        _isDebug(this) && console.log('room (Math.max)', room);

        if (isUnbreakableOversized) {
          _isDebug(this) && console.warn(
            '%c⚠️ UNSPLITTABLE OVERSIZED ELEMENT — SCALE IT',
            'color:white; background:red; font-weight:bold;',
            currentElement,
            `height: ${currentElementHeight}`
          );
          if (!points.length && currentElement === firstChild) {
            _isDebug(this) && console.warn('🅾️ (1) points.push(null) in isUnbreakableOversized');
            points.push(null);
            // 🤖 Early abort after placing sentinel: let the second pass handle next window.
            return finalize();
          }
          // 🤖 Early scaling here breaks strict geometry when the paginator
          //     later re-computes the window (moves to full-page). Better approach:
          //     - Register split (null/next) and let table.js decide scaling:
          //       either scale tail (if really tail case) or scale in full-page.
          //     - Leave this call disabled (see similar handling in the 'no children' branch).
          // this.fitElementWithinHeight(currentElement, room)
          if (nextElement) {
            const pushedNull = registerPoint(nextElement);
            // 🤖 Case: Unbreakable Oversized With Children — `pushedNull` means the next page must begin exactly at root's first child.
            // 🤖 Geometrically we cannot fit any tail content, so we stop and delegate to the fallback (second pass / scaling decision).
            if (pushedNull) return finalize();
          }
        } else {

          // FIXME: быстрый фикс, но помог. Проверить тщательно логику.
          // Element is unbreakable and fits a full page, but does not fit the tail.
          // Start the next page from currentElement (first slice may be empty when it is the first).
          // 🤖 If this starts the next page from currentElement, and it happens to be
          //     the very first child (empty first slice), registerPoint will push null
          //     and we should abort to let the second pass run immediately.
          if (registerPoint(currentElement)) return finalize();
        }
      }

    } else {

      // !currentElementChildren.length
      _isDebug(this) && console.log('🍎 currentElementChildren.length == 0');

      // 🤖 NOTE: scaling is intentionally disabled here (see commented code below).
      //     Tail vs full-page decisions are handled in a higher layer (row/table),
      //     which ensures consistent window geometry before any scaling occurs.

      const currentElementHeight = getHeightCached(currentElement);
      const isUnbreakableOversized =
        currentElementHeight > capacity &&
        (
          !localPoints.length ||
          (localPoints.length === 1 && localPoints[0] === null)
        );
      // * When the first part stays empty because of this element,
      // * the caller may reduce the element so that it fits there
      // * (see getSplitPointsPerCells). It needs to know how much.
      const noteFirstPartBlocker = () => {
        if (firstPartBlocker) {
          firstPartBlocker.element = currentElement;
          firstPartBlocker.overflow = overflowingBottom - floater;
        }
      };

      if (isUnbreakableOversized) {
        _isDebug(this) && console.warn(
          '%c⚠️ UNSPLITTABLE OVERSIZED ELEMENT — SCALE IT',
          'color:white; background:red; font-weight:bold;',
          currentElement,
          `height: ${currentElementHeight}`
        );
      }

      if (isUnbreakableOversized && !points.length && currentElement === firstChild) {
        _isDebug(this) && console.warn('🅾️ (2) points.push(null) in isUnbreakableOversized');
        noteFirstPartBlocker();
        points.push(null);
        // 🤖 Early abort after placing sentinel: proceed to second pass.
        return finalize();
      } else {
        // * A block that must keep its size moves with at most one element
        // * before it, as in the main flow of the page (see findNoScalePageStart).
        const atomicType = this.getAtomicType(currentElement);
        const noScaleStart = atomicType && this.isNoScaleBlock(currentElement)
          ? this.findNoScalePageStart(currentElement, points.at(-1), rootNode)
          : null;
        const point = noScaleStart
          ? noScaleStart.pageStart
          : this.findBetterPageStart(currentElement, points.at(-1), rootNode);
        // * The block (with the elements that go with it) starts the first part:
        // * that is decided by the caller (see firstPartBlocker).
        const isAtFirstPartStart = !points.length && point === firstChild;
        // * The block (with the elements that go with it) starts a later part:
        // * moving it on gives it no more room.
        const startsItsPart = points.length > 0 && point === points.at(-1);

        // * An atomic element is placed by the same rule as in
        // * the main flow of the page (see planMiddleBlockReduction): it is
        // * reduced to end this part, or it moves to the next part, and there
        // * it is reduced if it is taller than the room it gets.
        // * The content after it starts the next part. When the block is the
        // * last child of its wrappers, that content is after them; when there
        // * is none, the cell ends with the block, and the bottom edges of its
        // * wrappers (overflowingBottom) must fit in the part too.
        // * The rules depend on its type (see getAtomicType).
        if (atomicType && reductions && !isAtFirstPartStart) {
          const nextStart = nextElement || findNextContentInRoot.call(this, currentElement, rootNode);
          const tailBottom = nextElement ? undefined : overflowingBottom;
          const tailExtra = nextElement ? 0 : overflowingEndExtra;
          const plan = planMiddleBlockReduction.call(this, {
            element: currentElement,
            rootNode,
            floater,
            partTop: floater - capacity,
            fullPageHeight,
            tailBottom,
            tailExtra,
            mustFit: startsItsPart,
            isBestWindow: noScaleStart?.isBestWindow,
            top: getNormalizedTopCached,
            height: getHeightCached,
          });
          if (plan) {
            plan.forEach(reduction => reductions.push({ ...reduction, inFirstPart: !points.length }));
            // * The content after the block moves up by the same amount
            // * as all the content of the next part, so the next windows,
            // * which are measured from their first element, stay right.
            if (nextStart && registerPoint(nextStart)) return finalize();
            continue;
          }
          if (registerPoint(currentElement, point)) {
            noteFirstPartBlocker();
            return finalize();
          }
          // * In the next part, the block gets the room under the elements
          // * that go with it. If it is taller, it is reduced to that room,
          // * as it would be at the top of a new page in the main flow.
          // * The block starts the part after the point just registered: its
          // * number is the number of the points now.
          const roomPlan = planMiddleBlockReduction.call(this, {
            element: currentElement,
            rootNode,
            floater: getNormalizedTopCached(point) + fullPageHeight + extraRoomOfPart(points.length),
            fullPageHeight,
            tailBottom,
            tailExtra,
            mustFit: true,
            top: getNormalizedTopCached,
            height: getHeightCached,
          });
          if (roomPlan) {
            roomPlan.forEach(reduction => reductions.push({ ...reduction, inFirstPart: false }));
          }
          continue;
        }

        if (isUnbreakableOversized && points.length) {
          // 🤖 Keep scaling disabled here for the same reason as above: avoid early
          //     visual transform before the paginator repositions the window.
          // this.fitElementWithinHeight(currentElement, capacity)
          if (nextElement) {
            _isDebug(this) && console.warn('🅾️🅾️🅾️🅾️🅾️🅾️🅾️🅾️ registerPoint(nextElement)');
            const pushedNull = registerPoint(nextElement);
            // 🤖 Case: Unbreakable Oversized Without Children — `pushedNull` bubbles up when even the next sibling would start at the first child.
            // 🤖 Geometrically this declares the first page empty; we stop so the fallback logic can reschedule layout.
            if (pushedNull) {
              return finalize();
            }
          }
          continue;
        }

        // * If no children,
        // * move element to the next page.
        // * In the first part this also applies to an element taller than
        // * the window that sits inside wrappers (it is not firstChild itself):
        // * left in the first part, it would make that part taller than its window.
        const pushedNull = registerPoint(currentElement, point);
        // 🤖 Case: Move Current To Next Page — `pushedNull` here means even the first inline block must start on the next page, leaving the current slice blank.
        // 🤖 Geometrically we cannot consume height in the tail, so we bail out to let the fallback choose scaling/full-page flow.
        if (pushedNull) {
          noteFirstPartBlocker();
          return finalize();
        }
      }

    } // *** END of 'no children'

  }

  return finalize();
}

/**
 * Compute split points per cell for a row-like item.
 *
 * The cells of a row are cut at the same place, so the first part of the row
 * exists only if every cell has content for it. A cell reports an empty first
 * part with the [null] sentinel. Performs up to two passes:
 * 1) First pass with (firstPartHeight, fullPageHeight) per cell (minus shell).
 * 2) If any cell still reports an empty first part, rerun with
 *    fullPageHeight for both budgets: the row starts on the next page.
 *    After the second pass, sanitize [null] → [] and set
 *    needsScalingInFullPage=true if any persisted.
 *
 * A cell often has an empty first part because the element it starts with
 * cannot be split (an image, a block with a set height, the first lines
 * of a paragraph) and is taller than the window. Such an element may be
 * reduced to fit instead of moving it on:
 * - After the first pass, the elements are planned to be reduced if every
 *   cell with an empty first part has one, and each of them may be reduced:
 *   - it keeps more than minReductionRatio of the height it would have
 *     otherwise (see canReduceBlockIntoSpace);
 *   - or the space it is reduced into is at least half of the full height
 *     of the cell on a new page. Moving the element on would leave at least
 *     half of a page empty, and that is worse than a smaller element.
 *     This holds for an element taller than a full page too: on a new page
 *     it would be reduced to the page in any case.
 *   Only when all of them are reduced can the row start in this window.
 * - After the second pass, an element taller than a full page is planned
 *   to be reduced to the page, as it would be in any case. Only that element
 *   is reduced, not the content of the whole cell after it.
 *
 * An atomic element (see getAtomicType) that has content above it in its part and
 * does not fit in the rest of the part follows the same rule as in the main
 * flow of the page: it is planned to be reduced to end the part, or it moves
 * to the next part (see planMiddleBlockReduction). Each cell decides for its
 * own blocks. The content after the block starts the next part of the cell.
 *
 * This function does not change the page: it only plans the reductions.
 * The caller applies them (applyCellReductions) when it decides to cut
 * the row by these split points, and before cutting it. A caller that only
 * asks where the row could start, and then moves the row elsewhere,
 * leaves the elements as they are.
 * The split points are found as if the elements were already reduced:
 * a reduced element is wrapped in a block of its reduced height (see
 * fitElementWithinHeight), so the content after it moves up by the same
 * amount, and measuring the cell with its first window larger by that
 * amount finds the same points. The wrapper starts where the element
 * started, with the same space above it (see keepSpaceAboveReducedElement
 * in fitters.js).
 *
 * A table or a grid in a cell (a nested element) is split by its own
 * splitter, which writes the page: it makes the parts of the element. The
 * plan of a row is made many times (the two passes, the plans of the cells
 * that end before the row and of the last part, the questions of a grid
 * about where its row could start), and most of them are not used. A part
 * made for a plan that is not used would stay on the page, cut for a window
 * the element does not get. So the plan does not split a nested element
 * (nestedSplit.planOnly in getSplitPoints): it walks the rows of the element
 * as blocks that are not split. This is enough to decide which pass is used
 * and where the element starts, but the parts it plans are not exact: the
 * THEAD and the signposts of the next parts of a table are not counted, and
 * a row of the element that is taller than its part cannot start it. Whether
 * a table starts in a part is planned as its splitter decides it, since the
 * choice of the pass depends on it: with the signpost below the first part,
 * and with the smallest piece of a first row that does not fit whole (see
 * planNestedTableStart).
 * Then, only when the row is cut (writesNested) and a nested element was
 * met, the pass that the plan chose is planned again with the element split,
 * once: its parts are made for the window of that pass, and the next plans
 * of the same row place them as blocks (nestedSplit.done). This costs one
 * more plan, only for the rows with a nested element.
 * The plan may find that the element starts in the first part, while the
 * real split needs more room there (the signpost below its first part) and
 * moves the element whole. When the element starts its cell, the first
 * part of the cell is then empty, and the row starts a part on a new page,
 * in the second pass. The parts are already made then, and the second pass
 * places them as blocks. They fit there: an element that starts its cell
 * and moves whole is given the room of a part that starts with the row
 * (startsPartHeight in getSplitPoints), with what is above the content of
 * the cell. Test: 2370 case 13.
 * Two other ways were not taken: undoing the split of the element between
 * the plans (the split also cuts the rows of the element and reduces its
 * blocks, so undoing it is as hard as the split itself), and keeping
 * a nested element whole while the row is planned (then a row that starts
 * with a nested table could never start in the rest of a page).
 *
 * Returns:
 *  - splitPointsPerCell: Element[][] per cell
 *  - isFirstPartEmptyInAnyCell: boolean
 *  - needsScalingInFullPage: boolean
 *  - isFirstPartReduced: boolean, elements are planned to be reduced to fit
 *    the first window: the blocks the first part starts with, or blocks in
 *    the middle of it. The whole row may fit there then, and then there are
 *    no split points.
 *  - reductions: { target, reducedHeight, inFirstPart }[], the planned
 *    reductions of the pass whose split points are returned: of the blocks
 *    at the start of the first part (for the first window, or after the
 *    second pass for a full page) and of the blocks in the middle of a part.
 *    inFirstPart: the block is in the first piece of the row.
 *
 * @this {Node}
 * @param {Element[]} cells
 * @param {number[]} shells - per-cell shell heights
 * @param {Object} room - the room of the parts the row goes into. The
 *   element knows its edges, and gives the slicer the room of each kind of
 *   part the row can be in:
 * @param {number} room.first - the room of the first piece, in the current
 *   window
 * @param {number} room.startsPart - the room of a part that starts with the
 *   row, when its first piece moves on (the second pass below)
 * @param {number} [room.goesOn] - the room of a part where the row goes on
 *   from the piece before. By default, room.startsPart. A grid part where
 *   the row goes on has nothing above it, and a part that starts with the
 *   row has the row gap there.
 * @param {number} [room.endBelow] - what the part where the row ends draws
 *   below the row, and a part that ends at a cut inside the row does not:
 *   for a grid, the row gap before the next row, or the bottom edge of the
 *   grid after its last row. Only the end of the content needs room for it
 *   (see planCellsThatEndBeforeTheRow).
 * @param {number} [room.lastPartExtra] - how much more room the part where
 *   the row ends has than a part that ends at a cut: the last part of a
 *   table has no signpost below it. Every element of that part gets it
 *   (see planLastPartOfRow).
 * LEGACY(part-edges): room.movedWholeExtra, the room the first part gets
 *   back when the row starts a new page and the element moves there whole:
 *   the first part of a table has no signpost above it then
 *   (see dropLastCutIfRowEndFits).
 *   No element gives it now. The table puts the room
 *   of a part that moves whole in room.startsPart, as the grid does, so
 *   the first piece is planned for that room, and this extra room would
 *   be counted twice.
 * @param {Element} parentItem - parent row/container (for getSplitChildren)
 * @param {Object} [options]
 * @param {number} [options.minReductionRatio] - reduce an element in the first window
 *   if it keeps more than this share of its height (or if it gets at least half
 *   of the page, see above); 0 allows any reduction. By default, the limit
 *   of the kind of the element (see canReduceBlockIntoSpace).
 * @param {boolean} [options.isBestWindow] - the first window is the largest
 *   the row can get, so an element that must keep its size (isNoScaleBlock)
 *   may be reduced to fit it. By default, true when the first window is
 *   a full window.
 * @param {boolean} [options.writesNested] - the row is cut by the result, so
 *   a nested element is split for the pass that is used (see the nested
 *   elements above). Without it, nothing of the page is changed, as when a
 *   grid only asks where its row could start.
 */
export function getSplitPointsPerCells(
  cells,
  shells,
  room,
  parentItem,
  { minReductionRatio, isBestWindow, writesNested = false } = {},
) {
  _isDebug(this) && console.group('[✖️] getSplitPointsPerCells');

  const {
    first: rowFirstPartHeight,
    startsPart: rowFullPageHeight,
    goesOn: nextPartsHeight = rowFullPageHeight,
    // LEGACY(part-edges): movedWholeExtra = 0, see the note above.
    lastPartExtra = 0,
  } = room;
  // * What the part where the row ends draws below the row (room.endBelow):
  // * the room is planned by the edge of a cut, and the end of the content
  // * of a cell needs this much more (see planCellsThatEndBeforeTheRow).
  const endOfRowExtra = room.endBelow || 0;

  // * extra: how much a planned reduction frees in the first part of the cell.
  // * endExtra: the height below the row in the part where the row ends
  // * (see planCellsThatEndBeforeTheRow).
  // * lastPart: { index, extra }, the part planned as the last part of the
  // * row, which has more room (see planLastPartOfRow).
  // * How the nested elements are treated in the current plan (see the
  // * nested elements above and nestedSplit in getSplitPoints).
  let nestedSplit = null;

  const splitCell = (ind, partHeight, passLabel, extra = 0, endExtra = endOfRowExtra, lastPart = null) => {
    const cell = cells[ind];
    _isDebug(this) && console.group(`(${passLabel}) Split CELL.${ind} in:`, parentItem);

    // * A cell of a cut row goes on across the cut, so it is open there: the
    // * cuts of the row take away its margin, border and padding on the cut
    // * sides (see markSliceCutsInRows). The cell keeps what is above its
    // * content only where the row starts, and what is below its content
    // * only where its content ends. So the room of the first part keeps
    // * only the height above the content, the room of the next parts keeps
    // * nothing, and the height below the content is checked where the
    // * content of the cell ends (rootEndExtra in getSplitPoints).
    // * The shell of a cell holds both heights, and `parts` holds the height
    // * above the content (top, and the margin of a grid cell).
    const shell = shells[ind] || 0;
    const part = shells.parts?.[ind];
    const aboveContent = part ? part.top + (part.marginTop || 0) : shell;
    const belowContent = shell - aboveContent;
    const firstH = partHeight - aboveContent + extra;
    // * The room of the parts where the row goes on (nextPartsHeight) may be
    // * larger than the room of a part that starts with the row
    // * (rowFullPageHeight): for a grid, a part that starts with the row has
    // * the row gap above it, and a part where the row goes on has nothing.
    const fullH = nextPartsHeight;
    const firstPartBlocker = {};
    const middleReductions = [];
    // LEGACY(part-edges): const rooms = {}; the measurements for
    // dropLastCutIfRowEndFits, which is not called now.
    let pts = [];

    // TODO(cell-split-into-parts): a cell that is itself a table or a grid,
    // such as a table that is an item of a grid, is not split yet: its
    // splitter would put its parts into the row, out of the cell (see
    // isSplitIntoParts). Until it is, the cell is one block: it is whole
    // in the first part when it fits there with all that is around it,
    // otherwise the first part of the row is empty, and the row starts a new
    // part (the second pass below), where the cell is reduced to the page if
    // it is still taller (needsScalingInFullPage). Unlike an image, it is
    // not reduced into the rest of the first window. The user is told
    // about such a cell once, when a row with it is cut.
    const cellComputedStyle = this._DOM.getComputedStyle(cell);
    if (this.isSplitIntoParts(cell, cellComputedStyle)) {
      if (!reportedCellsSplitIntoParts.has(cell)) {
        reportedCellsSplitIntoParts.add(cell);
        this._context?.layoutIssues.report({
          kind: LAYOUT_ISSUE.unsupportedCellLayout,
          message: 'A cell that is itself a table or a grid is not split yet. The row is cut by its other cells, and this cell is laid out as one block, reduced to fit the page if needed.',
          element: cell,
        });
      }
      const lastPartRoom = lastPart?.index === 0 ? lastPart.extra : 0;
      const cellHeight = (part?.marginTop || 0)
        + this.getHeight(cell)
        + (parseFloat(cellComputedStyle.marginBottom) || 0);
      pts = cellHeight + endExtra <= partHeight + extra + lastPartRoom ? [] : [null];
      _isDebug(this) && console.log(`(${passLabel}) CELL.${ind} is split into parts, kept whole`, { cellHeight, partHeight, pts });
      _isDebug(this) && console.groupEnd();
      return { points: pts, blocker: null, middleReductions, partHeight, extra };
    }

    // * Prepare children splitting long nodes
    const ch = this.getSplitChildren(cell, rowFirstPartHeight - aboveContent, fullH, parentItem);
    if (ch.length) {
      const firstChild = ch[0];
      _isDebug(this) && console.log('firstChild', firstChild);
      // * Find split points
      pts = this.getSplitPoints({
        rootNode: cell,
        // * The shells of a table row hold the height above the content of
        // * each cell, measured with the cell aligned to the top.
        rootContentTop: shells.parts?.[ind]?.top,
        rootEndExtra: belowContent + endExtra,
        children: ch,
        firstPartHeight: firstH,
        fullPageHeight: fullH,
        firstChild,
        firstPartBlocker,
        reductions: middleReductions,
        lastPartIndex: lastPart ? lastPart.index : -1,
        lastPartExtra: lastPart ? lastPart.extra : 0,
        // LEGACY(part-edges): rooms,
        // * The part that starts with the row: the cell keeps what is above
        // * its content there.
        startsPartHeight: rowFullPageHeight - aboveContent,
        nestedSplit,
      });
    } else {
      _isDebug(this) && console.log(`(${passLabel}) empty cell #${ind}`);
    }

    _isDebug(this) && console.log(`(${passLabel}) return splitPoints for CELL#${ind}`, pts);
    _isDebug(this) && console.groupEnd();
    return {
      points: pts,
      blocker: firstPartBlocker.element ? firstPartBlocker : null,
      middleReductions,
      // LEGACY(part-edges): rooms,
      partHeight,
      extra,
    };
  };

  // * The part where the row ends may draw something below the row that the
  // * parts where the row goes on do not: for a grid, the row gap at a cut
  // * between rows, or the bottom edge of the grid after its last row
  // * (endOfRowExtra). The
  // * row ends where its longest cell ends, which is known only when all the
  // * cells are planned. So each cell is planned with endOfRowExtra below its
  // * content, as if it ended the row: the reductions of blocks planned for
  // * it then leave room for it too, when a reduced block lets the row fit
  // * whole. Then each cell that ends in a part before the last part of the
  // * row is planned again without it: the row goes on there, so nothing is
  // * below the cell, and its last part may hold more. Planned without it,
  // * the cell can only end in the same part or earlier.
  // * The order matters. Planned without the edge first and checked after,
  // * a block at the end of a cell would already be reduced to the room
  // * without the edge (see planFirstPartBlockerReduction): the row would
  // * then fit whole, but not with the edge below it, and would move on.
  // * Checking the end of the content is enough here, as the edge takes
  // * room: an element above the end that does not fit means the end does
  // * not fit either.
  const planCellsThatEndBeforeTheRow = (pass, label) => {
    if (!endOfRowExtra) return pass;
    const lastPart = Math.max(...pass.map(result => result.points.length));
    return pass.map((result, ind) => (result.points.length < lastPart
      ? splitCell(ind, result.partHeight, `${label} not at the end`, result.extra, 0)
      : result));
  };
  // * The reductions of blocks in the middle of the cells, planned while
  // * finding the points of the pass that is used.
  const getMiddleReductions = (results) => results.flatMap(result => result.middleReductions);

  const emptyFirstPartIndexes = (results) => results
    .map((result, ind) => (isFirstSliceEmpty(result.points) ? ind : -1))
    .filter(ind => ind >= 0);

  // * The first pass: the first part in the given window. When the first
  // * part of a cell is empty because the block it starts with does not fit
  // * there, the block is planned to be reduced (see
  // * planFirstPartBlockerReduction), if that can be done in every such
  // * cell, and those cells are planned again with the room it frees.
  // * lastPart: the part planned as the last part of the row, which has
  // * more room (see planLastPartOfRow). The reduction of a block at the
  // * start of the first part depends on that room too.
  // * Returns the results of the cells (pass), the reductions of the blocks
  // * the first part starts with (startReductions), and whether there are
  // * any (isReduced).
  const planFirstPass = (lastPart = null) => {
    const pass = cells.map((cell, ind) => splitCell(ind, rowFirstPartHeight, '•', 0, endOfRowExtra, lastPart));
    let startReductions = [];
    let isReduced = false;
    const empty = emptyFirstPartIndexes(pass);
    if (empty.length) {
      const plans = empty.map(ind => {
        const plan = planFirstPartBlockerReduction.call(this, {
          blocker: pass[ind].blocker,
          cell: cells[ind],
        });
        if (!plan) return null;
        // * The space the element is reduced into is its reduced height.
        // * At the top of a new page, the element would get this space plus
        // * the extra room of a full page (the cell there has no padding
        // * and borders above the element, as here).
        return {
          ...plan,
          mayReduce: this.canReduceBlockIntoSpace({
            space: plan.reducedHeight,
            height: plan.height,
            fullWindow: plan.reducedHeight + (rowFullPageHeight - rowFirstPartHeight),
            kind: this.getAtomicType(pass[ind].blocker.element),
            minRatio: minReductionRatio,
            element: plan.target,
            isBestWindow: isBestWindow ?? rowFirstPartHeight >= rowFullPageHeight,
            isInRow: true,
          }),
        };
      });
      const canReduceAll = plans.every(plan => plan && plan.mayReduce);
      _isDebug(this) && console.log('[•] first part blockers', { plans, canReduceAll, minReductionRatio });
      if (canReduceAll) {
        isReduced = true;
        // * A block the first part starts with is in the first piece of
        // * the row (inFirstPart, as for a block that ends the first part).
        startReductions = plans.map(({ target, reducedHeight }) => ({ target, reducedHeight, inFirstPart: true }));
        empty.forEach((ind, i) => {
          pass[ind] = splitCell(ind, rowFirstPartHeight, '•+', plans[i].overflow, endOfRowExtra, lastPart);
        });
        this.strictAssert(
          !emptyFirstPartIndexes(pass).length,
          '[getSplitPointsPerCells] the first part is still empty after planning to reduce the elements that blocked it',
        );
      }
    }
    return { pass, startReductions, isReduced };
  };

  // * The second pass: the row starts a new part, with the room of a part
  // * that starts with the row. Nothing planned in the first pass is used.
  // * A block the first part of a cell starts with is reduced to that room
  // * if it does not fit. Returns the same as planFirstPass.
  const planSecondPass = (lastPart = null) => {
    const pass = cells.map((cell, ind) => splitCell(ind, rowFullPageHeight, '••', 0, endOfRowExtra, lastPart));
    const startReductions = [];
    emptyFirstPartIndexes(pass).forEach(ind => {
      const plan = planFirstPartBlockerReduction.call(this, {
        blocker: pass[ind].blocker,
        cell: cells[ind],
      });
      if (plan) {
        startReductions.push({ target: plan.target, reducedHeight: plan.reducedHeight, inFirstPart: true });
        pass[ind] = splitCell(ind, rowFullPageHeight, '••+', plan.overflow, endOfRowExtra, lastPart);
      }
    });
    return { pass, startReductions, isReduced: startReductions.length > 0 };
  };

  // * Plans the part where the row ends with the room it has, when that
  // * room is larger than the room of a part that ends at a cut: the last
  // * part of a table has no signpost below it (room.lastPartExtra).
  // * More room may let the rest of the row fit in the part before it, so
  // * which part is the last one is decided here, from the end:
  // * 1. The pass gives the plan by the edge of a cut. Its last part is the
  // *    part where the longest cell ends.
  // * 2. The part before it is planned as the last part, with the room for
  // *    all of its elements (lastPartIndex in getSplitPoints). The cells
  // *    whose content reaches that part are planned again, the others keep
  // *    their plan. If the content of every cell ends there, the rest of
  // *    the row fits in it: that plan is taken, and the part before it is
  // *    tried in the same way.
  // * 3. If it does not fit, the part where the row ends is planned with its
  // *    room, so that a block at the end of a cell keeps the size it fits
  // *    in there.
  // * The plan that is taken holds the cuts and the reductions of blocks
  // * together, as getSplitPoints found them for that room. When the first
  // * part is planned as the last one and a block it starts with is reduced,
  // * the whole pass is planned again (planPass): that reduction depends on
  // * the room of the first part.
  const planLastPartOfRow = (planned, planPass, label) => {
    if (!(lastPartExtra > 0)) return planned;
    const planWithLastPart = (current, index) => {
      const lastPart = { index, extra: lastPartExtra };
      if (index === 0 && current.startReductions.length) {
        return planPass(lastPart);
      }
      return {
        ...current,
        pass: current.pass.map((result, ind) => (result.points.length >= index
          ? splitCell(ind, result.partHeight, `${label} last part ${index}`, result.extra, endOfRowExtra, lastPart)
          : result)),
      };
    };
    let current = planned;
    let lastPart = Math.max(...current.pass.map(result => result.points.length));
    let isPlannedWithLastPart = false;
    while (lastPart > 0) {
      const tried = planWithLastPart(current, lastPart - 1);
      const fits = !emptyFirstPartIndexes(tried.pass).length
        && tried.pass.every(result => result.points.length <= lastPart - 1);
      if (!fits) break;
      current = tried;
      lastPart -= 1;
      isPlannedWithLastPart = true;
    }
    return isPlannedWithLastPart ? current : planWithLastPart(current, lastPart);
  };

  // * Plans the row and returns the result. With startsNewPart, only the
  // * second pass is planned: the row starts a new part.
  const planRow = (startsNewPart = false) => {
    const first = startsNewPart ? null : planFirstPass();
    const isFirstPartEmptyInAnyCell = startsNewPart || emptyFirstPartIndexes(first.pass).length > 0;
    _isDebug(this) && console.log('🧽🧽🧽🧽🧽🧽🧽 isFirstPartEmptyInAnyCell', isFirstPartEmptyInAnyCell);

    let splitPointsPerCell;
    let reductions;
    let isFirstPartReduced = false;
    let needsScalingInFullPage = false;

    if (!isFirstPartEmptyInAnyCell) {
      first.pass = planCellsThatEndBeforeTheRow(first.pass, '•');
      const used = planLastPartOfRow(first, planFirstPass, '•');
      const middleReductions = getMiddleReductions(used.pass);
      reductions = [...used.startReductions, ...middleReductions];
      // * A block reduced to end the first part may be the last content
      // * of its cell, and then the whole row may fit in the first window.
      isFirstPartReduced = used.isReduced || middleReductions.some(reduction => reduction.inFirstPart);
      splitPointsPerCell = used.pass.map(result => result.points);
    } else {
      // * 2nd pass: the row starts on a full page.
      const second = planSecondPass();
      second.pass = planCellsThatEndBeforeTheRow(second.pass, '••');
      const used = planLastPartOfRow(second, planSecondPass, '••');
      reductions = [...used.startReductions, ...getMiddleReductions(used.pass)];
      splitPointsPerCell = used.pass.map(result => result.points);
      _isDebug(this) && console.log('[••] splitPointsPerCell', splitPointsPerCell);

      for (let i = 0; i < splitPointsPerCell.length; i++) {
        const pts = splitPointsPerCell[i];
        if (isFirstSliceEmpty(pts) && pts.length === 1) {
          _isDebug(this) && console.log('🧽🧽🧽🧽🧽🧽🧽 needsScalingInFullPage', splitPointsPerCell[i]);
          splitPointsPerCell[i] = [];
          needsScalingInFullPage = true;
        }
      }
    }

    // LEGACY(part-edges): the check of the last cut after the plan. The room of
    // the last part was given only to the end of the content of each cell, so
    // a cut was made before that end when the content above it did not fit
    // the room of a part with a signpost, and the check took that cut away.
    // The reductions of blocks planned for the cut stayed. planLastPartOfRow
    // plans the last part with its room for all of its elements, with the
    // cuts and the reductions together.
    // // * The cells are planned with the room of the last part where their
    // // * content ends, but a cut is made before that end when the content
    // // * above it does not fit the room of a part with a signpost. So the last
    // // * cut is checked on the plan (see dropLastCutIfRowEndFits).
    // const firstPartExtra = isFirstPartEmptyInAnyCell ? movedWholeExtra : 0;
    // // * The part where the row ends has more room when endOfRowExtra is less
    // // * than 0.
    // const lastPartHasMoreRoom = endOfRowExtra < 0;
    // if (!needsScalingInFullPage && (lastPartHasMoreRoom || firstPartExtra > 0)) {
    //   splitPointsPerCell = dropLastCutIfRowEndFits({
    //     splitPointsPerCell,
    //     roomsPerCell: usedPass.map(result => result.rooms),
    //     // * The room of the last part is already in the end of the content of
    //     // * the cells (contentEnd, planned with endOfRowExtra): it is not
    //     // * added again.
    //     extra: 0,
    //     // * In the second pass the row starts a new page. When the element
    //     // * moves there whole, its first part has no signpost above it either.
    //     firstPartExtra,
    //   });
    // }

    return { splitPointsPerCell, isFirstPartEmptyInAnyCell, needsScalingInFullPage, isFirstPartReduced, reductions };
  };

  // * The plan, which does not split the nested elements. When the row is
  // * cut and a nested element was met, the pass it chose is planned again
  // * with the nested elements split (see the nested elements above).
  nestedSplit = { planOnly: true, blocks: new WeakSet(), found: false };
  let result = planRow();
  if (writesNested && nestedSplit.found) {
    _isDebug(this) && console.log('[✖️] plan again with the nested elements split', { startsNewPart: result.isFirstPartEmptyInAnyCell });
    nestedSplit = { done: new WeakSet() };
    result = planRow(result.isFirstPartEmptyInAnyCell);
  }

  _isDebug(this) && console.groupEnd('[✖️] getSplitPointsPerCells');
  return result;
}

// LEGACY(part-edges): the arguments of getSplitPointsPerCells before it took
// one room object. The room of the row came in separate numbers, which each
// element filled in its own way: a grid gave rowEndExtra and nextPartsHeight,
// a table lastPartExtra and movedWholeExtra. In the room object rowEndExtra
// and lastPartExtra are one height below the end of the row, room.endBelow,
// with a sign.
// export function getSplitPointsPerCells(
//   cells,
//   shells,
//   rowFirstPartHeight,
//   rowFullPageHeight,
//   parentItem,
//   { minReductionRatio, isBestWindow, lastPartExtra = 0, movedWholeExtra = 0, rowEndExtra = 0, nextPartsHeight = rowFullPageHeight } = {},
// ) {
//   // * The height below the row in the part where the row ends, more than in
//   // * the other parts of the row: the edge below it (rowEndExtra), less the
//   // * room that part gets back (lastPartExtra). ...
//   const endOfRowExtra = rowEndExtra - lastPartExtra;
//   ...
//   if (!needsScalingInFullPage && (lastPartExtra > 0 || firstPartExtra > 0)) {
//     splitPointsPerCell = dropLastCutIfRowEndFits({ ... });
//   }
// }

/**
 * Takes away the last cut of a row when the part after it fits in the part
 * before it, with the extra room that part gets as the last part.
 *
 * LEGACY(part-edges): no caller now. planLastPartOfRow in
 * getSplitPointsPerCells plans the last part with its room for all of its
 * elements, and takes the cuts and the reductions of blocks from one plan.
 * This check changed only the cuts, so a reduction planned for the cut it
 * took away was still applied.
 *
 * getSplitPointsPerCells plans the room of the last part with the cells
 * (endOfRowExtra), so the end of the content of each cell (contentEnd)
 * already holds it, and it passes no extra here. That room is given only
 * where the content ends, and a cut is made before that end when the
 * content above it does not fit the room of a part with a signpost: so
 * this check is still needed. The caller calls it only when the last part,
 * or a first part that moves whole (firstPartExtra), has more room. The
 * text below tells how the check works.
 *
 * The pieces of a row are planned for the room of a part that is not the
 * last one: below it, the table draws a signpost that it goes on. The part
 * that holds the end of the last row of a table is the last part, and it
 * has no such signpost, so it has more room (extra). Which part that is,
 * is known only when all the cuts are planned: it is the part where the
 * content of the longest cell ends. Each cell is planned on its own, and
 * a cell that ends earlier ends in a part that is not the last one, so
 * the extra room cannot be given to each cell where its content ends.
 *
 * So the check is made on the plan, before the row is cut: if the content
 * of every cell that reaches the last part ends within the room of the
 * part before it plus the extra room, the last cut is not needed. That
 * part becomes the last one. Only the last cut is checked: the parts
 * before it are not the last part, and their plan does not change.
 *
 * @param {Object} params
 * @param {(Element|null)[][]} params.splitPointsPerCell - the cuts of each
 *   cell (see getSplitPoints)
 * @param {Object[]} params.roomsPerCell - the rooms of each cell, filled
 *   by getSplitPoints: `{ bottoms, contentEnd }`
 * @param {number} params.extra - the extra room of the last part; 0 when
 *   the row is not the last one of the table
 * @param {number} [params.firstPartExtra] - more extra room when the last
 *   part is part 0 of the plan and it is the first part of the element on
 *   a new page: the element moves there whole, and that part has no
 *   signpost above it (see _getExtraRoomOfPartThatMovesWhole in table.js)
 * @returns {(Element|null)[][]} the cuts, without the last one when it is
 *   not needed
 */
export function dropLastCutIfRowEndFits({ splitPointsPerCell, roomsPerCell, extra = 0, firstPartExtra = 0 }) {
  const cutCount = Math.max(0, ...splitPointsPerCell.map(points => points.length));
  if (!cutCount) {
    return splitPointsPerCell;
  }
  // * The part before the last one is part `last`: part 0 is before the
  // * first cut, and part i + 1 starts at cut i.
  const last = cutCount - 1;
  const room = extra + (last === 0 ? firstPartExtra : 0);
  const fits = splitPointsPerCell.every((points, index) => {
    if (points.length < cutCount) {
      // * The content of this cell ends before the last part.
      return true;
    }
    const rooms = roomsPerCell[index];
    return points[last] !== null
      && Number.isFinite(rooms?.contentEnd)
      && Number.isFinite(rooms?.bottoms?.[last])
      && rooms.contentEnd <= rooms.bottoms[last] + room;
  });
  if (!fits) {
    return splitPointsPerCell;
  }
  return splitPointsPerCell.map(points => (points.length === cutCount ? points.slice(0, -1) : points));
}

/**
 * Applies the reductions planned by getSplitPointsPerCells.
 * Each reduced block is wrapped in a block of its reduced height
 * (see fitElementWithinHeight). Returns these wrappers.
 *
 * @this {Node}
 * @param {{ target: Element, reducedHeight: number }[]} [reductions]
 * @returns {Element[]}
 */
export function applyCellReductions(reductions) {
  // * The reductions are planned from exact heights (see getReducedPartExact),
  // * so the block is reduced by its exact height too.
  return (reductions || [])
    .map(({ target, reducedHeight }) => this.fitElementWithinHeightExactly(target, reducedHeight))
    .filter(Boolean);
}

/**
 * A split point may be a reduced block, or an element inside it: a block
 * that moves to the next part of a row starts that part. After the
 * reduction, the block is inside a wrapper of a fixed height
 * (applyCellReductions), and the part must start at that wrapper.
 * Otherwise the cut would leave an empty copy of the wrapper, with its
 * height, at the end of the part before it.
 *
 * @this {Node}
 * @param {(Element|null)[][]} splitPointsPerCell
 * @param {Element[]} wrappers - the wrappers of the reduced blocks
 * @returns {(Element|null)[][]}
 */
export function moveSplitPointsToReductionWrappers(splitPointsPerCell, wrappers) {
  if (!wrappers.length) {
    return splitPointsPerCell;
  }
  return splitPointsPerCell.map(points => (points || []).map(point => (
    point && wrappers.find(wrapper => wrapper.contains(point))
  ) || point));
}

/**
 * Plans how to reduce an element that cannot be split and keeps the first part
 * of a cell empty (see firstPartBlocker in getSplitPoints), so that it fits there.
 *
 * The element is measured together with its wrappers that hold nothing else:
 * their padding and borders belong to it on the page. An image is reduced
 * by itself, inside them (see getReducedPart), and other elements are
 * reduced with them. The heights in the plan are those of the reduced part.
 * Whether it may be reduced is decided by the caller (see canReduceBlockIntoSpace).
 *
 * Returns null when there is nothing to reduce or it cannot fit.
 *
 * @this {Node}
 */
/**
 * The children of an element in a cell for the plan of a row, when the
 * element is split by its own splitter into parts (see nestedSplit in
 * getSplitPoints). Returns null when the element is split as usual.
 *
 * While the row is only planned, the element is not split: its rows (the
 * rows of a table, without the THEAD, or the items of a grid) are its
 * children, and each of them is a block that is not split. A part of the
 * element that is already made for this row is a block too.
 *
 * @this {Node}
 */
/**
 * Whether a nested table, in the plan of a row, cannot keep its first row in
 * the part that ends at floater: the row and the signpost below the part do
 * not fit there (see the plan of nested elements in getSplitPointsPerCells).
 * Its splitter then moves it whole to the next part. A table of one row has
 * no part without its end, so it needs no signpost.
 *
 * @this {Node}
 * @param {Element} element
 * @param {(element: Element) => number} getBottom - the bottom of an element
 *   in the coordinates of floater
 * @param {number} floater - the bottom of the current part
 * @returns {boolean}
 */
// * The smallest number of lines of a piece of a row of a table, as the
// * splitter of the table counts it (_minPartLines in table.js).
const NESTED_TABLE_MIN_PART_LINES = 2;

/**
 * How a nested table starts, in the plan of a row, in the part that ends at
 * floater (see the plan of nested elements in getSplitPointsPerCells). A part
 * of a table that does not end it has a signpost below it.
 * - The first row and the signpost fit, or the whole table fits: null, the
 *   rows are planned as blocks.
 * - The first row does not fit with the signpost, but its smallest piece does
 *   (the smallest number of lines in each cell, as the splitter of the table
 *   cuts it): `{ nextPartAt }`, the second row. The splitter will cut the
 *   first row and start the table here. Only a row the splitter cuts counts:
 *   not a no-break row, not a row with ROWSPAN (see _isRowNoBreak and
 *   _resolveOverflowingRow in table.js). A no-break cell is one block, so
 *   the piece holds all of it.
 * - Otherwise `{ movesWhole: true }`: the splitter moves the table whole to
 *   the next part.
 * A table of one row is planned as a block, as before (a long row of such
 * a table does not start in the rest of a page).
 *
 * @this {Node}
 * @param {Element} element
 * @param {(element: Element) => number} getTop - the top of an element in
 *   the coordinates of floater
 * @param {(element: Element) => number} getBottom - the bottom, the same
 * @param {number} floater - the bottom of the current part
 * @returns {{ movesWhole?: boolean, nextPartAt?: Element } | null}
 */
function planNestedTableStart(element, getTop, getBottom, floater) {
  if (this._DOM.getElementTagName(element) !== 'TABLE') return null;
  if (this.isNotBreakable(element) || !this.isSplitIntoParts(element)) return null;
  const signpostHeight = parseFloat(this._config?.splitLabelHeight) || 0;
  if (!(signpostHeight > 0)) return null;
  const rows = [...element.rows].filter(row => this._DOM.getElementTagName(row.parentElement) !== 'THEAD');
  if (rows.length < 2) return null;
  if (getBottom(rows[0]) + signpostHeight <= floater) return null;
  const firstRow = rows[0];
  const isCut = !this.isNotBreakable(firstRow)
    && ![...firstRow.cells].some(cell => cell.rowSpan !== 1);
  if (!isCut) return { movesWhole: true };
  const rowTop = getTop(firstRow);
  const minRowHeight = this.getTableRowShellHeights(firstRow, { minRowLines: NESTED_TABLE_MIN_PART_LINES }).minRowHeight;
  const wholeCellsHeight = Math.max(0, ...[...firstRow.cells]
    .filter(cell => this.isNotBreakable(cell))
    .map(cell => getBottom(cell) - rowTop));
  const pieceHeight = Math.max(minRowHeight, wholeCellsHeight);
  if (Number.isFinite(pieceHeight) && rowTop + pieceHeight + signpostHeight <= floater) {
    return { nextPartAt: rows[1] };
  }
  return { movesWhole: true };
}

// LEGACY(nested-first-row-piece): no longer called, see planNestedTableStart.
function nestedTableMovesWhole(element, getBottom, floater) {
  if (this._DOM.getElementTagName(element) !== 'TABLE') return false;
  if (this.isNotBreakable(element) || !this.isSplitIntoParts(element)) return false;
  const signpostHeight = parseFloat(this._config?.splitLabelHeight) || 0;
  if (!(signpostHeight > 0)) return false;
  const rows = [...element.rows].filter(row => this._DOM.getElementTagName(row.parentElement) !== 'THEAD');
  if (rows.length < 2) return false;
  return getBottom(rows[0]) + signpostHeight > floater;
}

function getNestedSplitChildren(element, nestedSplit) {
  if (!nestedSplit) return null;
  if (nestedSplit.blocks?.has(element) || nestedSplit.done?.has(element)) return [];
  if (!nestedSplit.planOnly) return null;
  if (this.isNotBreakable(element) || !this.isSplitIntoParts(element)) return null;
  nestedSplit.found = true;
  const rows = this._DOM.getElementTagName(element) === 'TABLE'
    ? [...element.rows].filter(row => this._DOM.getElementTagName(row.parentElement) !== 'THEAD')
    : [...this._DOM.getChildren(element)];
  rows.forEach(row => nestedSplit.blocks.add(row));
  return rows;
}

function planFirstPartBlockerReduction({ blocker, cell }) {
  if (!blocker || !(blocker.overflow > 0)) {
    return null;
  }
  // * Only an atomic element is reduced (see getAtomicType). The lines of
  // * a paragraph that is cut, a short paragraph and a no-hanging element
  // * move on as they are.
  if (!this.getAtomicType(blocker.element)) {
    return null;
  }
  const outer = getOuterOnlyChildWrapper.call(this, blocker.element, cell);
  const { target, height } = getReducedPartIn.call(this, blocker.element, outer, blocker.overflow);
  const reducedHeight = height - blocker.overflow;
  if (!(reducedHeight > 0)) {
    return null;
  }
  return {
    target,
    height,
    reducedHeight,
    overflow: blocker.overflow,
  };
}

/**
 * Plans how to reduce a block that cannot be split and does not fit in the
 * rest of a part of a cell, so that the block ends the part. This is asked
 * for a block with content above it in the part (it may move on instead),
 * and, with mustFit, for a block that starts its part or has moved to it
 * (there is no larger room for it).
 *
 * For the reader, the content of a cell is a flow like the main flow of the
 * page, so the block follows the same media policy (canReduceBlockIntoSpace):
 * - only an atomic element is reduced (getAtomicType);
 * - it is reduced by the rules of its type: an image, for example, if it
 *   keeps more than 80% of its height, or if the space left is at least
 *   half of a full part. Otherwise it moves on, and the space above stays
 *   empty.
 * The block is measured together with its wrappers that hold nothing else.
 * When the block is the last content of its wrappers, their bottom edges
 * (tailBottom) stay in the part too, and the block is reduced so that they fit.
 * An image is reduced by itself, inside its wrappers and caption, and the
 * rules count only the image (see getReducedPart). In a figure with several
 * images, the images of the figure above the block in the same part share
 * the reduction, with one scale, as in the main flow (see
 * getFigureImagesAbove); whether the block stays is decided by the block
 * alone.
 * A block that must keep its size moves on, unless the element that would
 * move with it already starts the part (isBestWindow, see
 * findNoScalePageStart): then moving gives it no more room.
 *
 * Returns the planned reductions, { target, reducedHeight }[], or null
 * when the block moves on.
 *
 * @this {Node}
 * @param {Object} params
 * @param {Element} params.element - the block, an atomic element (getAtomicType)
 * @param {Element} params.rootNode - the cell
 * @param {number} params.floater - the bottom of the current part, in the cell
 * @param {number} [params.partTop] - the top of the current part, in the cell;
 *   without it, no images of a figure above the block are reduced with it
 * @param {number} params.fullPageHeight - the height of a full part
 * @param {number} [params.tailBottom] - the bottom of the wrappers that end with the block
 * @param {boolean} [params.mustFit] - the block is reduced to the space without the policy:
 *   it starts its part, or it has moved to the part, and there is no larger room for it
 * @param {boolean} [params.isBestWindow] - the space is the largest the block can get
 * @param {Function} params.top - measures the top of an element in the cell
 * @param {Function} params.height - measures the height of an element
 */
function planMiddleBlockReduction({ element, rootNode, floater, partTop, fullPageHeight, tailBottom, tailExtra = 0, mustFit, isBestWindow, top, height }) {
  const outer = getOuterOnlyChildWrapper.call(this, element, rootNode);
  const outerTop = top(outer);
  const outerHeight = height(outer);
  // * When the block ends the content of the cell, the bottom edges of its
  // * wrappers are below it (tailBottom), with the height below the content
  // * of the cell where the row ends (tailExtra, held in tailBottom). That
  // * height may be less than nothing: the last part of a table has no
  // * bottom signpost, and the end of the row has its room more. So it is
  // * added to the bottom of the block too, and the lower of the two is the
  // * bottom.
  // * A wrapper with display: contents has no bottom edge to measure,
  // * and it adds nothing under the block.
  const bottom = Math.max(outerTop + outerHeight + tailExtra, Number.isFinite(tailBottom) ? tailBottom : -Infinity);
  const overflow = bottom - floater;
  const part = getReducedPartIn.call(this, element, outer, overflow);
  const space = part.height - overflow;
  if (!(space > 0) || !(space < part.height)) {
    return null;
  }
  const mayReduce = mustFit || this.canReduceBlockIntoSpace({
    space,
    height: part.height,
    fullWindow: fullPageHeight - part.fixed,
    kind: this.getAtomicType(element),
    element,
    isBestWindow,
    isInRow: true,
  });
  if (!mayReduce) {
    return null;
  }
  const above = Number.isFinite(partTop) && this.getAtomicType(element) === 'media'
    ? this.getFigureImagesAbove(element, rootNode, partTop, top)
    : [];
  if (!above.length) {
    return [{ target: part.target, reducedHeight: space }];
  }
  const aboveHeight = above.reduce((sum, image) => sum + image.height, 0);
  const scale = 1 - overflow / (part.height + aboveHeight);
  return [...above, part].map(({ target, height: partHeight }) => ({
    target,
    reducedHeight: Math.trunc(partHeight * scale),
  }));
}

/**
 * The highest ancestor of an element, inside rootNode, that ends with it:
 * the element is the last child of its parent, and the parent is the last
 * child of its own parent, and so on. Their bottom padding and border are
 * right below the element, so a part that holds the element holds them too.
 * Returns the element itself when it is not the last child of its parent.
 * The chain stops below rootNode: the bottom of rootNode is the bottom of
 * the row, not of its content.
 *
 * It replaces a climb that stopped at a parent with a next sibling, before
 * the parent: then the padding and border of that parent were not counted
 * under its last child, and a part could end lower than its room (see
 * findContainerEndingWithLegacy).
 *
 * @this {Node}
 */
function findContainerEndingWith(element, rootNode) {
  let container = element;
  while (
    container.parentElement
    && container.parentElement !== rootNode
    && rootNode.contains(container.parentElement)
    && !this._DOM.getRightNeighbor(container)
  ) {
    container = container.parentElement;
  }
  return container;
}

// LEGACY(container-climb): not called; replaced by findContainerEndingWith.
// It stopped climbing at an ancestor that has a next sibling, so the bottom
// padding and border of that ancestor were not counted under its last child.
function findContainerEndingWithLegacy(currentElement, rootNode) {
  let containerElement = currentElement;
  if (currentElement.parentElement && rootNode.contains(currentElement.parentElement)) {
    let ancestor = currentElement.parentElement;
    while (ancestor && rootNode.contains(ancestor)) {
      if (ancestor === rootNode) {
        // 🤖 Stop climbing before hitting the root itself — its height reflects row layout, not local overflow.
        break;
      }
      if (this._DOM.getRightNeighbor(ancestor)) {
        break;
      }
      containerElement = ancestor;
      ancestor = ancestor.parentElement;
    }
  }
  return containerElement;
}

/**
 * The part of a block to reduce when it must get lower by `overflow`
 * (see getReducedPart): its image, measured against the outer wrapper of
 * the block, or the outer wrapper itself. The image is used only when
 * reducing it alone leaves it some height; otherwise the caption and
 * frames take the whole space, and the whole block is reduced.
 *
 * @this {Node}
 */
function getReducedPartIn(element, outer, overflow) {
  // * Exact heights: the overflow is measured exactly (see getReducedPartExact).
  const outerHeight = this.getHeight(outer);
  const part = this.getReducedPartExact(element, outerHeight);
  if (!part.isImage || !(part.height - overflow > 0)) {
    return { target: outer, height: outerHeight, fixed: 0, isImage: false };
  }
  return part;
}

/**
 * Finds the first element after the given one inside the root, in the order
 * of the document: its next sibling, or the next sibling of the nearest
 * parent that has one. Returns null when the element ends the root.
 *
 * @this {Node}
 */
function findNextContentInRoot(element, root) {
  for (let current = element; current && current !== root; current = this._DOM.getParentNode(current)) {
    const next = this._DOM.getRightNeighbor(current);
    if (next) {
      return next;
    }
  }
  return null;
}

/**
 * Climbs from the element through the parents that have no other flow children,
 * up to the root (not including it). Returns the outermost of them that has
 * a box of its own: a parent with display: contents has no height to measure
 * and cannot be scaled, so it is passed through but not returned.
 *
 * @this {Node}
 */
function getOuterOnlyChildWrapper(element, root) {
  let current = element;
  let outerBox = element;
  let parent = this._DOM.getParentNode(current);
  while (parent && parent !== root && this.getFlowChildren(parent).length === 1) {
    current = parent;
    if (this._DOM.getComputedStyle(current).display !== 'contents') {
      outerBox = current;
    }
    parent = this._DOM.getParentNode(current);
  }
  return outerBox;
}

/**
 * Slices rootNode content (supports nested elements) into parts by splitPoints.
 *
 * 1. Clones rootNode.
 * 2. Removes content outside the split range.
 * 3. Returns each clone as-is (rootNode preserved as wrapper).
 *
 * Differs from sliceNodeContentBySplitPoints: returns rootNode clones, not neutral blocks.
 *
 * @param {Object} param0
 * @param {number} index - Debug index for logging purposes.
 * @param {Node} rootNode - The container node whose content will be split.
 * @param {Element[]} splitPoints - Elements marking where each split should occur.
 * @returns {Node[]} - An array of rootNode clones, each containing a portion of the content.
 *
 * @this {Node}
 */
export function sliceNodeBySplitPoints({ index, rootNode, splitPoints }) {
  _isDebug(this) && console.group(`🔪 (${index}) sliceNodeBySplitPoints`, splitPoints);

  const slices = [];

  // Expectations for input:
  // - splitPoints is sanitized upstream (no sentinel/null markers).
  // - An empty array means "no split" and yields a single full-content slice.
  // - Every point must be an Element contained within rootNode's subtree.
  if (splitPoints.length > 0) {
    this.strictAssert(
      splitPoints.every(p => p !== null),
      'sliceNodeBySplitPoints: splitPoints contains null — sanitize upstream before slicing'
    );
  }
  this.strictAssert(
    splitPoints.every(p => !p || (p.nodeType === Node.ELEMENT_NODE && (rootNode === p || rootNode.contains(p)))),
    'sliceNodeBySplitPoints: split point is not an Element within rootNode'
  );

  for (let i = 0; i <= splitPoints.length; i++) {
    const startElement = splitPoints[i - 1] ?? null;
    const endElement = splitPoints[i] ?? null;

    // * The parents of the split points are cut: they go on from the part
    // * before and to the next part. They are marked before cloning, so that
    // * their copies in the slice can be told from the elements that start
    // * or end in it (see normalizeContentCuts).
    const continued = [
      ...markContinuedParents.call(this, startElement, rootNode, CONTINUED_FROM_ABOVE),
      ...markContinuedParents.call(this, endElement, rootNode, CONTINUED_BELOW),
    ];
    const slice = this.cloneAndCleanOutsideRange(rootNode, startElement, endElement);
    // * Range is [startElement .. endElement) — end is exclusive.
    continued.forEach(({ element, attribute }) => element.removeAttribute(attribute));

    this.normalizeContentCuts({
      slice,
      top: startElement !== null,
      bottom: endElement !== null,
    });

    if (this._DOM.getChildNodes(slice).length > 0) {
      slices.push(slice);
    }
  }

  _isDebug(this) && console.log(slices);
  _isDebug(this) && console.groupEnd(`🔪 (${index}) sliceNodeBySplitPoints`);
  return slices;
}

// * Temporary attributes for the parents of a split point, see markContinuedParents.
const CONTINUED_FROM_ABOVE = 'html2pdf4doc-continued-from-above';
const CONTINUED_BELOW = 'html2pdf4doc-continued-below';

/**
 * Marks the parents of a split point inside the root with a temporary
 * attribute, and returns them with it, so that the attribute can be removed.
 *
 * @this {Node}
 */
function markContinuedParents(point, root, attribute) {
  const marked = [];
  for (let parent = point && this._DOM.getParentNode(point); parent && parent !== root; parent = this._DOM.getParentNode(parent)) {
    parent.setAttribute(attribute, '');
    marked.push({ element: parent, attribute });
  }
  return marked;
}

/**
 * Removes the edges of a slice where it is cut.
 *
 * The elements on the edge of a slice are of two kinds:
 * - an element that is cut goes on from the part before or to the next part.
 *   It is a parent of a split point (see markContinuedParents). Its margin,
 *   padding and border on the cut side are removed: that edge is not the
 *   edge of the element, and a border there would close it too early;
 * - an element that starts or ends in this part, at its edge, is whole
 *   there. Only its margin on that side is removed: a margin at the edge of
 *   a page adds only empty space. Its padding and border stay, so that a
 *   frame that ends in this part is drawn closed.
 * The finding of split points counts the height of a part the same way (see
 * getSplitPoints).
 *
 * @this {Node}
 */
export function normalizeContentCuts({
  slice,
  top = false,
  bottom = false,
}) {
  if (!slice) {
    _isDebug(this) && console.log('[normalizeContentCuts] no slice has been passed; return');
    return
  };

  if (top) {
    const topChain = [...this.getFirstChildrenChain(slice)];
    topChain.forEach(el => (
      el.hasAttribute(CONTINUED_FROM_ABOVE) ? this.markCleanTopCut(el) : this.markTopCut(el)
    ));
    _isDebug(this) && console.log('[normalizeContentCuts] topChain 👗', topChain);
  }

  if (bottom) {
    const bottomChain = [...this.getLastChildrenChain(slice)];
    bottomChain.forEach(el => (
      el.hasAttribute(CONTINUED_BELOW) ? this.markCleanBottomCut(el) : this.markBottomCut(el)
    ));
    _isDebug(this) && console.log('[normalizeContentCuts] bottomChain 👗', bottomChain);
  }

  slice.querySelectorAll(`[${CONTINUED_FROM_ABOVE}], [${CONTINUED_BELOW}]`).forEach(el => {
    el.removeAttribute(CONTINUED_FROM_ABOVE);
    el.removeAttribute(CONTINUED_BELOW);
  });
}

/**
 * Slices rootNode content (supports nested elements) into parts by splitPoints.
 *
 * 1. Clones rootNode.
 * 2. Removes content outside the split range.
 * 3. Extracts inner content into neutral containers.
 *
 * Returns neutral containers with content slices, discards rootNode itself.
 *
 * @param {Object} param0
 * @param {number} index - Debug index for logging purposes.
 * @param {Node} rootNode - The container node whose content will be split.
 * @param {Element[]} splitPoints - Elements marking where each split should occur.
 * @returns {Node[]} - An array of wrapper nodes, each containing a portion of the content.
 *
 * @this {Node}
 */
export function sliceNodeContentBySplitPoints({ index, rootNode, splitPoints }) {
  _isDebug(this) && console.group(`🔪 (${index}) sliceNodeContentBySplitPoints`);

  const slices = [];

  for (let i = 0; i <= splitPoints.length; i++) {
    const startElement = splitPoints[i - 1] ?? null;
    const endElement = splitPoints[i] ?? null;

    // * Clone rootNode and remove content outside [startElement, endElement)
    const slice = this.cloneAndCleanOutsideRange(rootNode, startElement, endElement);
    _isDebug(this) && console.log({slice});

    // * Create a neutral wrapper for extracted content
    const wrapper = this.createNeutralBlock();

    // * Move inner content from the cloned rootNode slice to the neutral wrapper.
    // * The cloned rootNode itself is discarded: we split content, not root wrapper.
    while (slice.firstChild) {
      wrapper.appendChild(slice.firstChild);
    }

    if (wrapper.childNodes.length > 0) {
      slices.push(wrapper);
    }
  }

  _isDebug(this) && console.log(slices);

  _isDebug(this) && console.groupEnd(`🔪 (${index}) sliceNodeContentBySplitPoints`);
  return slices;
}

// 🤖 Helper: check sentinel that marks an empty first slice in split points result
export function isFirstSliceEmpty(points) {
  if (!Array.isArray(points)) {
    return false;
  }
  return points.length > 0 && points[0] === null;
}

/**
 * @this {Node}
 *
 * Clone the root node and keep only the range between startElement and endElement.
 * Removes all nodes outside this range (before start, after end, including end).
 * Used for DOM slicing (e.g., splitting pages).
 *
 * Text nodes are removed too, not only elements. The text of the content is
 * wrapped in elements before the split, so the text nodes left are mostly
 * white space, such as the line break and the indent before a closing tag.
 * Usually they draw nothing, but in a block with preserved white space,
 * such as PRE, the white space after the last line is one more line: kept
 * in a piece that ends before it, it made the piece one line taller than
 * the slicer planned, and the piece was reduced to fit its page.
 *
 * @param {Node} root - Node to clone and trim.
 * @param {Element|null} startElement - First element of the range.
 * @param {Element|null} endElement - Last element of the range.
 * @returns {Node} - Trimmed clone.
 */
export function cloneAndCleanOutsideRange(root, startElement, endElement) {
  startElement && startElement.setAttribute('split', `start`);
  endElement && endElement.setAttribute('split', `end`);
  // * The copy keeps the marks of the elements in it (see cloneWithMarks):
  // * a piece must know, for example, that an image in it must keep its size.
  let clone = this.cloneWithMarks(root);

  // Delete elements before startPoint (if startPoint is not the first)
  if (startElement) {
    // * remove siblings to left
    let startEl = clone.querySelector(`[split="start"]`);
    let prev = startEl.previousSibling;
    while (prev) {
      let toRemove = prev;
      prev = prev.previousSibling;
      toRemove.remove();
    }
    // * remove ancestors outside range
    let ancestor = startEl.parentElement;
    while (ancestor && ancestor !== root) {
      let sibling = ancestor.previousSibling;
      while (sibling) {
        let toRemove = sibling;
        sibling = sibling.previousSibling;
        toRemove.remove();
      }
      ancestor = ancestor.parentElement;
    }
    startEl.removeAttribute('split'); // * Clear attribute
  }

  // Delete elements after and including endPoint (if endPoint is not the last)
  if (endElement) {
    // * remove siblings to right and element
    let endEl = clone.querySelector(`[split="end"]`);
    let next = endEl.nextSibling;
    while (next) {
      let toRemove = next;
      next = next.nextSibling;
      toRemove.remove();
    }
    // * remove ancestors outside range
    let ancestor = endEl.parentElement;
    while (ancestor && ancestor !== root) {
      let sibling = ancestor.nextSibling;
      while (sibling) {
        let toRemove = sibling;
        sibling = sibling.nextSibling;
        toRemove.remove();
      }
      ancestor = ancestor.parentElement;
    }
    endEl.remove(); // * remove end element
  }
  // * Clear attributes
  startElement && startElement.removeAttribute('split');
  endElement && endElement.removeAttribute('split');
  return clone;
}
