import * as Logging from '../../utils/logging.js';

// * A word is the text up to and with the space or the hyphen after it:
// * a line can end only there.
const WORD_END = /(?<=\s|-)/;

// * A rounding margin for the positions of the pieces (in px).
const EPSILON = 0.5;

// LEGACY(paragraph-lines): used only by the methods with the same mark.
// SEE splitTextByWordsGreedyWithSpacesFilter(node) in DOM
const WORD_JOINER = '';

export default class Paragraph {
  constructor({
    config,
    DOM,
    node,
    selector,
  }) {
    // * From config:
    this._debug = config.debugMode ? { ...config.debugConfig.paragraph } : {};
    this._assert = config.consoleAssert ? true : false;
    // * Private
    this._DOM = DOM;
    this._selector = selector;
    this._node = node;


    // todo
    // 1) move to config
    // Paragraph:
    this._minParagraphLeftLines = 2;
    this._minParagraphDanglingLines = 2;

    // calculate
    this._minParagraphBreakableLines = this._minParagraphLeftLines + this._minParagraphDanglingLines || 2;

    Object.assign(this, Logging);
  }

  // * A paragraph is cut between two of its lines. The browser gives the
  // * positions of elements, not of lines of text, so the lines are made
  // * into elements: each group of lines becomes a textGroup, a block that
  // * can start a page. Its top is then the top of the new page, and the
  // * preview puts the page break before it.
  // *
  // * The work is done in two steps, so that the browser lays out the
  // * document once and not after every change:
  // * 1. Read. The paragraph is not changed. Its content is taken apart
  // *    into pieces: words of the text, BR, and inline elements that are
  // *    not divided (an image, an inline-block). The position of each
  // *    piece tells where a new line starts.
  // * 2. Write. The groups of lines are cut out of the paragraph, from the
  // *    last one to the first, and put back as textGroups. An inline
  // *    element that a cut goes through, such as a long link, is divided:
  // *    the browser makes a copy of it for the part after the cut.
  // *
  // * The first and the last lines are kept together (see
  // * _minParagraphLeftLines and _minParagraphDanglingLines), so that a
  // * break never leaves one line of a paragraph alone on a page. A
  // * paragraph with fewer lines than both of them together is not cut.
  split(node) {
    this._debug._ && console.group('Paragraph.split', [node]);

    if (this._node.hasMark(node, 'split')) {
      // * This node has already been divided into groups of lines,
      // * so we just return them:
      this.logGroupEnd('already split');
      return this._DOM.getChildren(node);
    }

    const pieces = this._collectPieces(node);
    const lineStarts = this._findLineStarts(pieces);
    this._debug._ && console.log('pieces', pieces, '\nlineStarts', lineStarts);

    if (lineStarts.length < this._minParagraphBreakableLines) {
      this.logGroupEnd(`few lines (${lineStarts.length}) - not to break it up`);
      return [];
    }

    // * A group starts at the first line, then at each line between the
    // * lines that are kept together at the start and at the end.
    const groupStarts = [
      lineStarts[0],
      ...lineStarts.slice(
        this._minParagraphLeftLines,
        lineStarts.length - this._minParagraphDanglingLines + 1
      ),
    ];

    const groups = this._cutIntoGroups(node, pieces, groupStarts);
    groups.forEach((group, index) => { group.dataset.child = index });

    this._node.setMark(node, 'split');
    this.logGroupEnd(`split into ${groups.length} groups of ${lineStarts.length} lines`);
    return groups;
  }

  // * Takes the content of the node apart into pieces, in the order of the
  // * text: { node, start, end } for a word of a text node, and { element }
  // * for a BR or for an inline element that is not divided. Only reads.
  _collectPieces(node) {
    const pieces = [];

    const visit = (parent) => {
      for (const child of this._DOM.getChildNodes(parent)) {

        if (this._DOM.isTextNode(child)) {
          let start = 0;
          for (const word of this._DOM.getNodeValue(child).split(WORD_END)) {
            // * A space alone has no place of its own: it may be collapsed,
            // * or stay at the end of a line.
            word.trim() && pieces.push({ node: child, start, end: start + word.length });
            start += word.length;
          }
          continue;
        }

        if (!this._DOM.isElementNode(child)) {
          continue;
        }

        if (this._DOM.getElementTagName(child) === 'BR') {
          pieces.push({ element: child });
          continue;
        }

        const style = this._DOM.getComputedStyle(child);
        if (style.display === 'none') {
          continue;
        }

        // * Only the text of a plain inline element runs on over lines:
        // * an inline-block, an image or an element marked not to be
        // * divided keeps its content on one line.
        const isDivisible = (style.display === 'inline' || style.display === 'contents')
          && !this._node.isNotBreakable(child, style);
        if (isDivisible) {
          visit(child);
        } else {
          pieces.push({ element: child });
        }
      }
    };

    visit(node);
    return pieces;
  }

  // * Returns the indexes of the pieces that start a line. Only reads.
  // * A piece starts a new line when it is below the previous piece, or
  // * when it is lower and to the left of it: with a small line height the
  // * boxes of the text on two lines can overlap, while a piece on the
  // * same line is always to the right of the one before it.
  // * The positions are taken from DOMRect: offsetTop does not give the
  // * lines of an inline element, and in Firefox it is unreliable for them.
  _findLineStarts(pieces) {
    const range = document.createRange();
    const starts = [];
    let previous = null;

    pieces.forEach((piece, index) => {
      const rects = this._getPieceRects(piece, range);
      if (!rects.length) {
        return;
      }
      const current = rects[0];
      const isNewLine = !previous
        || current.top >= previous.bottom - EPSILON
        || (current.left < previous.right - EPSILON && current.top > previous.top + EPSILON);
      isNewLine && starts.push(index);
      // * A word that runs on over two lines ends on the second one.
      previous = rects[rects.length - 1];
    });

    return starts;
  }

  _getPieceRects(piece, range) {
    if (piece.element) {
      return piece.element.getClientRects();
    }
    // * The space after a word is left out: at the end of a line it may
    // * be drawn on that line or not at all.
    const text = this._DOM.getNodeValue(piece.node).slice(piece.start, piece.end);
    range.setStart(piece.node, piece.start);
    range.setEnd(piece.node, piece.start + text.trimEnd().length);
    return range.getClientRects();
  }

  // * Cuts the content of the node into groups of lines, from the last group
  // * to the first, so that the places of the pieces before a cut stay valid.
  // * Everything before the first group start goes into the first group.
  _cutIntoGroups(node, pieces, groupStarts) {
    const range = document.createRange();
    const groups = [];

    for (let i = groupStarts.length - 1; i >= 0; i--) {
      range.setEnd(node, this._DOM.getChildNodes(node).length);
      if (i === 0) {
        range.setStart(node, 0);
      } else {
        this._setRangeStartBefore(range, pieces[groupStarts[i]], node);
      }

      // * The inline elements that the cut goes through stay with the part
      // * before the cut, and the browser makes copies of them for the part
      // * after it. The copies are the first element of each level of the
      // * cut content, from the outside in.
      const cutAncestors = [];
      for (let el = range.startContainer; el !== node; el = el.parentNode) {
        this._DOM.isElementNode(el) && cutAncestors.unshift(el);
      }

      const content = range.extractContents();

      let copy = content.firstChild;
      for (const original of cutAncestors) {
        this._node.copyMarksToClone(original, copy);
        copy = copy.firstChild;
      }

      const group = this._node.createTextGroup();
      this._DOM.insertAtEnd(group, content);
      groups.unshift(group);
    }

    this._DOM.insertAtEnd(node, ...groups);
    return groups;
  }

  // * Sets the start of the range just before the piece. When the piece is
  // * the first thing in an inline element, the start is moved out of that
  // * element, so that the cut does not leave an empty copy of it at the end
  // * of the line before.
  _setRangeStartBefore(range, piece, node) {
    let container;
    let offset;
    if (piece.element) {
      container = piece.element.parentNode;
      offset = [...this._DOM.getChildNodes(container)].indexOf(piece.element);
    } else {
      container = piece.node;
      offset = piece.start;
    }

    while (container !== node && offset === 0) {
      const parent = container.parentNode;
      offset = [...this._DOM.getChildNodes(parent)].indexOf(container);
      container = parent;
    }

    range.setStart(container, offset);
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _estimateLineCount(element) {
    return Math.ceil(this._DOM.getElementOffsetHeight(element) / this._node.getLineHeight(element))
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _splitComplexTextBlockIntoLines(node) {

    // TODO "complexTextBlock"

    this._debug._ && console.group('_splitComplexTextBlockIntoLines', [node]);

    if (this._estimateLineCount(node) < this._minParagraphBreakableLines) {

      this.logGroupEnd('few lines - Not to break it up');
      // Not to break it up
      return []
    }

    if (this._node.hasMark(node, 'split')) {
      // * This node has already been processed and has lines and groups of lines inside it,

      this.logGroupEnd(this._selector.split);
      // * so we just return those child elements:
      return this._DOM.getChildren(node);
    }

    const nodeChildren = this._node.getPreparedChildren(node);
    const extendedChildrenArray = nodeChildren.map(
      element => {
        const lineHeight = this._node.getLineHeight(element);
        const height = this._DOM.getElementOffsetHeight(element);
        const left = this._DOM.getElementOffsetLeft(element);
        const top = this._DOM.getElementOffsetTop(element);
        //// const lines = ~~(height / lineHeight);
        // * We round up to account for inline elements
        // * whose height is less than the sum of line heights.
        const lines = Math.ceil(height / lineHeight);
        const text = this._DOM.getInnerHTML(element);

        return {
          element,
          lines,
          left,
          top,
          height,
          lineHeight,
          text
        }
      }
    );
    this._debug._ && console.log(
      '\n🚸 nodeChildren',[...nodeChildren],
      '\n🚸 extendedChildrenArray',[...extendedChildrenArray]
    );

    // !!!
    // ? break it all down into lines

    // * Process the children of the block:
    const partiallyLinedChildren = extendedChildrenArray.flatMap((item) => {
      // * Break it down as needed:
      if ((item.lines > 1) && !this._node.isNotBreakable(item.element)) {
        return this._breakItIntoLines(item.element); // array
      }
      // * otherwise keep the original element:
      return item.element;
    });
    this._debug._ && console.log('\n🚸🚸🚸\n partiallyLinedChildren',[...partiallyLinedChildren]);

    // * Prepare an array of arrays containing references to elements
    // * that fit into the same row:
    const groupedPartiallyLinedChildren = partiallyLinedChildren.reduce(
      (result, currentElement, currentIndex, array) => {

        // * If this is the very beginning, we start a new line:
        if (!result.length) {
          result = [[currentElement]];
          this._debug._ && console.log('%c➡️ ◼️ start the first line:', 'font-weight: bold; color: yellow; background-color: #808080;', currentElement);
          return result;
        }

        const currentLine = result.at(-1);

        // * If BR is encountered, we start a new empty line:
        if(this._DOM.getElementTagName(currentElement) === 'BR' ) {
          currentLine.push(currentElement);
          result.push([]); // => will be: currentLine.length === 0;
          this._debug._ && console.log('↩️ (BR) add to line last element:', currentElement);
          return result;
        }

        // * If the last element was BR, we end current line and start a new one:
        if(currentLine.length === 0) {
          this._debug._ && console.log('⬆️ add to line 1st element:', currentElement);
          currentLine.push(currentElement);
          return result;
        }

        const isVerticalDrop = this._node.isVerticalDrop(currentLine.at(-1), currentElement);

        // * If this is a new line:
        if(isVerticalDrop) {
          result.push([currentElement]);
          this._debug._ && console.log('%c➡️ ◼️ start new line with current:', 'font-weight: bold; color: yellow; background-color: #808080;', currentElement);
          return result;
        }

        if((!isVerticalDrop)) {
          this._debug._ && console.log('⬆️ add to line:', currentElement);
          currentLine.push(currentElement);
          return result;
        }

        this.strictAssert(
            true,
            'groupedPartiallyLinedChildren: An unexpected case of splitting a complex paragraph into lines.',
            '\nOn the element:',
            currentElement
        );
      }, []
    );

    this._debug._ && console.log(
      '🟡🟡🟡 groupedPartiallyLinedChildren \n',
      groupedPartiallyLinedChildren.length,
      [...groupedPartiallyLinedChildren]
    );

    // Consider the paragraph partitioning settings:
    // * this._minParagraphBreakableLines
    // * this._minParagraphLeftLines
    // * this._minParagraphDanglingLines

    if (groupedPartiallyLinedChildren.length < this._minParagraphBreakableLines) {
      this._debug._ && console.log(
          'groupedPartiallyLinedChildren.length < this._minParagraphBreakableLines',
          groupedPartiallyLinedChildren.length, '<', this._minParagraphBreakableLines
        );

      this.logGroupEnd('NOT _splitComplexTextBlockIntoLines');
      // Not to break it up
      return []
    }

    const firstUnbreakablePart = groupedPartiallyLinedChildren.slice(0, this._minParagraphLeftLines).flat();
    const lastUnbreakablePart = groupedPartiallyLinedChildren.slice(-this._minParagraphDanglingLines).flat();
    this._debug._ && console.log(
      'groupedPartiallyLinedChildren', [...groupedPartiallyLinedChildren],
      '\n', 'minLeftLines =', this._minParagraphLeftLines,
      '\n', firstUnbreakablePart,
      '\n', 'minDanglingLines =', this._minParagraphDanglingLines,
      '\n', lastUnbreakablePart
    );
    groupedPartiallyLinedChildren.splice(0, this._minParagraphLeftLines, firstUnbreakablePart);
    groupedPartiallyLinedChildren.splice(-this._minParagraphDanglingLines, this._minParagraphDanglingLines, lastUnbreakablePart);

    // * Then collect the resulting children into rows
    // * which are not to be split further.
    const linedChildren = groupedPartiallyLinedChildren.map(
      (arr, index) => {
        // * Create a new line
        let newLine;

        // const line = this._node.createWithFlagNoBreak();
        // (arr.length > 1) && line.classList.add('group🛗');
        // line.setAttribute('role', 'group〰️');

        if (arr.length == 0) {
          newLine = arr[0];
          newLine.setAttribute('role', '🚫');
          this.strictAssert(arr.length == 0, 'The string cannot be empty (_splitComplexTextBlockIntoLines)')
        // } else if (arr.length == 1) {
        //   newLine = arr[0];
        // * Wrap every split line in textGroup to stabilize measurements:
        // * each line gets a block-level wrapper, while inline flow is preserved inside the group,
        // * keeping the original visual appearance.`
        } else {
          const group = this._node.createTextGroup();
          newLine = group;
          // * Replace the array of elements with a line
          // * that contains all these elements:
          this._DOM.insertBefore(arr[0], newLine);
          this._DOM.insertAtEnd(newLine, ...arr);
        }
        newLine.dataset.child = index;

        // * Return a new unbreakable line.
        return newLine;
      }
    );

    this.logGroupEnd('OK _splitComplexTextBlockIntoLines');

    this._node.setMark(node, 'split');

    return linedChildren
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _breakItIntoLines(splittedItem) {
    // return splittedItem
    // *** item.lines > 1 && !this._node.isNoBreak
    this._debug._ && console.group('_breakItIntoLines', [splittedItem]);

    // *** over-checking
    if (this._node.isNoBreak(splittedItem)) {
      this.logGroupEnd('isNoBreak');
      return splittedItem
    }

    // * TEXT NODE
    if (this._node.isWrappedTextNode(splittedItem)) {
      const newLines =  this._breakWrappedTextNodeIntoLines(splittedItem);
      this.logGroupEnd('TextNode newLines');
      return newLines
    }

    // * INLINE NODE
    this.logGroupEnd('(recursive _breakItIntoLines)');
    return this._processNestedInlineElements(splittedItem);
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _processNestedInlineElements(node) {
    this._debug._ && console.group('_processNestedInlineElements', [node]);
    const preparedChildren = this._getNestedInlineChildren(node);
    const linedChildren = preparedChildren.flatMap(child => {
      return (this._estimateLineCount(child) > 1) ? this._breakItIntoLines(child) : child;
    });
    const splitters = this._findNewLineStarts(linedChildren, node);

    const parts = splitters.map((splitter, i) => {
      const startElement = linedChildren[splitter];
      const endElement = linedChildren[splitters[i + 1]];
      return this._node.cloneAndCleanOutsideRange(node, startElement, endElement);
    });
    this._DOM.insertInsteadOf(node, ...parts);

    this.logGroupEnd('Nested Inline parts');
    return parts;
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _getNestedInlineChildren(element) {
    let nestedInlineChildren = [...this._DOM.getChildNodes(element)]
    .reduce(
      (acc, item) => {

        // TODO: use a more detailed algorithm from 'children'

        // * wrap text node, use element.nodeType
        if (this._node.isSignificantTextNode(item)) {
          const textNodeWrapper = this._node.createTextNodeWrapper();
          this._DOM.wrap(item, textNodeWrapper);
          acc.push(textNodeWrapper); // TODO
          return acc;
        }

        // * no offset parent (contains) -> _node.getPreparedChildren
        if (!this._DOM.getElementOffsetParent(item)) {
          const ch = this._node.getPreparedChildren(item);
          ch.length > 0 && acc.push(...ch);
          return acc;
        }

        // * normal -> _getNestedInlineChildren
        if (this._DOM.isElementNode(item)) {
          const innerChildren = this._getNestedInlineChildren(item);
          innerChildren.forEach(item => acc.push(item))
          return acc;
        };

      }, [])

  return nestedInlineChildren;
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _makeWordsFromTextNode(splittingTextNode) {
    // Split the splittingTextNode into <html2pdf4doc-word>.

    // * array with words:
    const wordArray = this._node.splitTextByWordsGreedy(splittingTextNode);
    this._debug._ && console.log('wordArray', wordArray);

    // * array with words wrapped with the inline tag 'html2pdf4doc-word':
    const wrappedWordArray = wordArray.map((item, index) => {
      return this._node.createWord(item + WORD_JOINER, index);
    });
    this._debug._ && console.log('wrappedWordArray', wrappedWordArray);

    return {wordArray, wrappedWordArray}
  }

  // _splitTextNodeIntoWords

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _breakWrappedTextNodeIntoLines(splittedItem) {
    splittedItem.classList.add('🔠_breakItIntoLines');
    splittedItem.classList.add('🚫_must_be_removed');

    const {
      wordArray,
      wrappedWordArray,
    } = this._makeWordsFromTextNode(splittedItem);

    // Replacing the contents of the splittedItem with a span sequence:
    // splittedItem.innerHTML = '';
    this._DOM.setInnerHTML(splittedItem, '');
    this._DOM.insertAtEnd(splittedItem, ...wrappedWordArray);
    // this._DOM.insertInsteadOf(splittedItem, ...wrappedWordArray);

    // Split the splittedItem into lines.
    // Let's find the elements that start a new line.

    const beginnerNumbers = this._findNewLineStarts(wrappedWordArray, splittedItem);

    // Create the needed number of lines,
    // fill them with text from wordArray, relying on the data from beginnerNumbers,
    // and replace splittedItem with these lines:
    // * insert new lines before the source element,
    const newLines = beginnerNumbers.reduce(
      (result, currentElement, currentIndex) => {
        const line = this._node.createTextLine();

        const start = beginnerNumbers[currentIndex];
        const end = beginnerNumbers[currentIndex + 1];
        // FIXME
        // ? need to add safety spaces at both ends of the line:
        // const text = ' ' + wordArray.slice(start, end).join(WORD_JOINER) + WORD_JOINER + ' ';
        const text = wordArray.slice(start, end).join(WORD_JOINER) + WORD_JOINER;
        this._DOM.setInnerHTML(line, text);
        this._DOM.insertBefore(splittedItem, line);

        result.push(line);
        return result;
      }, []);

    // * and then delete the source element.
    splittedItem.remove();
    return newLines;
  }

  // LEGACY(paragraph-lines): not called. split() finds the lines by reading
  // the positions of the words through Range, without changing the DOM.
  // This method belongs to the other way, kept for reference: it wraps each
  // word in a tag and measures the tags, which makes the browser lay out
  // the document again after each change.
  _findNewLineStarts(wrappedWordsArray, wrapper) {
    // * The heuristics _findNewLineStarts stop working if the line height is small
    // * and the lines overlap each other. Therefore, we set a temporary protective line height,
    // * which will make the difference between lines more explicit;
    // * it does not affect the calculation result — we need the beginnings of lines,
    // * not their vertical parameters.
    const cashInlineLineHeight = wrapper.style.lineHeight;
    wrapper.style.lineHeight = 2;

    // Cache geometry for this single measurement pass.
    // We read layout from the browser only once per element and reuse it in comparisons/logs.
    const rectCache = new WeakMap();
    const getRectCached = (element) => {
      if (!element) return null;
      const cached = rectCache.get(element);
      if (cached) return cached;
      const rect = this._DOM.getElementBCR(element);
      rectCache.set(element, rect);
      return rect;
    };

    // Line start detection in Firefox is unreliable via offsetTop for inline fragments.
    // Compute it from DOMRect:
    const getTopCached = (element) => getRectCached(element)?.top;
    const getBottomCached = (element) => getRectCached(element)?.bottom;

    // Split the splittedItem into lines.
    // Let's find the elements that start a new line.

    const newLineStartNumbers = wrappedWordsArray.reduce(
      (result, currentWord, currentIndex) => {
        const prevWord = currentIndex > 0 ? wrappedWordsArray[currentIndex - 1] : null;
        // * prevBottom <= currTop means the next token starts a new line.
        const prevBottom = currentIndex > 0 ? getBottomCached(prevWord) : undefined;
        const currTop = getTopCached(currentWord);
        const isNewLine = (currentIndex > 0) ? (prevBottom <= currTop) : false;
        if (isNewLine) {
          result.push(currentIndex);
        }
        return result;
      }, [0]
    );

    // * return initial style
    wrapper.style.lineHeight = cashInlineLineHeight;
    return newLineStartNumbers
  }
}
