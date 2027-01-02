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

    const { pieces, starts: lineStarts } = this._findLineStarts(node, this._collectPieces(node));
    this._debug._ && console.log('pieces', pieces, '\nlineStarts', lineStarts);

    if (lineStarts.length < this._minParagraphBreakableLines) {
      this.logGroupEnd(`few lines (${lineStarts.length}) - not to break it up`);
      return [];
    }

    // * A group starts at the first line, then at each line between the
    // * lines that are kept together at the start and at the end.
    let groupStarts = [
      lineStarts[0],
      ...lineStarts.slice(
        this._minParagraphLeftLines,
        lineStarts.length - this._minParagraphDanglingLines + 1
      ),
    ];
    // * A group does not start right after a no-hanging element, so that
    // * the element does not end a page.
    if (this._node.holdsNoHanging(node)) {
      groupStarts = groupStarts.filter((start, index) => index === 0
        || !this._endsNoHangingElement(node, pieces, start));
    }

    // * The cuts are planned while the paragraph is still as it was:
    // * only reads, before any change.
    const cuts = groupStarts.slice(1).map(start => this._planCut(node, pieces[start - 1], pieces[start]));
    const alignLast = this._planAlignLast(node, pieces, groupStarts);

    const groups = this._cutIntoGroups(node, cuts);
    groups.forEach((group, index) => {
      group.dataset.child = index;
      alignLast[index] && (group.style.textAlignLast = alignLast[index]);
    });

    this._node.setMark(node, 'split');
    this.logGroupEnd(`split into ${groups.length} groups of ${lineStarts.length} lines`);
    return groups;
  }

  // * Whether a no-hanging element inside the node ends right before the
  // * piece: it holds the piece before and not this one. A BR between them
  // * ends the same line and is not text that the element introduces.
  _endsNoHangingElement(node, pieces, index) {
    let previous = index - 1;
    while (previous > 0 && pieces[previous].element
      && this._DOM.getElementTagName(pieces[previous].element) === 'BR') {
      previous -= 1;
    }
    const piece = pieces[previous];
    const next = pieces[index].node || pieces[index].element;
    for (let el = piece.element || piece.node.parentElement; el && el !== node; el = el.parentElement) {
      if (this._node.isNoHanging(el) && !el.contains(next)) return true;
    }
    return false;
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
        // * an inline-block, an image, an SVG or an element marked not to be
        // * divided keeps its content on one line (see isPlainInline).
        const isDivisible = this._node.isPlainInline(child, style)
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
  // * when it is lower and back at the start side of it: with a small line
  // * height the boxes of the text on two lines can overlap, while a piece
  // * on the same line goes on in the direction of the text. Lower alone is
  // * not enough: a subscript is lower on the same line. The start side is
  // * the left one, or the right one in right-to-left text.
  // * The positions are taken from DOMRect: offsetTop does not give the
  // * lines of an inline element, and in Firefox it is unreliable for them.
  // * A word longer than a line runs on over two or more lines: its letters
  // * are measured one by one to find where each of its lines starts, and
  // * the word becomes a piece for each line, so that it can be cut there
  // * too. Returns the pieces, with such words divided, and the indexes of
  // * the pieces that start a line.
  _findLineStarts(node, pieces) {
    const range = document.createRange();
    const isRTL = this._DOM.getComputedStyle(node).direction === 'rtl';
    const isBack = isRTL
      ? (current, previous) => current.right > previous.left + EPSILON
      : (current, previous) => current.left < previous.right - EPSILON;
    const isNewLine = (current, previous) => current.top >= previous.bottom - EPSILON
      || (isBack(current, previous) && current.top > previous.top + EPSILON);

    const result = [];
    const starts = [];
    let previous = null;
    const add = ({ piece, first, last }) => {
      (!previous || isNewLine(first, previous)) && starts.push(result.length);
      result.push(piece);
      previous = last;
    };

    for (const piece of pieces) {
      const rects = this._getPieceRects(piece, range);
      if (!rects.length) {
        result.push(piece);
        continue;
      }
      if (piece.node && rects.length > 1) {
        this._divideByLines(piece, range, isNewLine).forEach(add);
        continue;
      }
      // * A piece of several boxes that is not text, such as an element that
      // * must not be divided, ends on the line of its last box.
      add({ piece, first: rects[0], last: rects[rects.length - 1] });
    }

    return { pieces: result, starts };
  }

  // * Divides a word of a text node into a piece for each of its lines,
  // * by the boxes of its letters. Only reads.
  _divideByLines(piece, range, isNewLine) {
    const text = this._DOM.getNodeValue(piece.node).slice(piece.start, piece.end).trimEnd();
    const parts = [];
    let partStart = piece.start;
    let first = null;
    let last = null;

    for (let i = 0; i < text.length; i++) {
      range.setStart(piece.node, piece.start + i);
      range.setEnd(piece.node, piece.start + i + 1);
      const rect = range.getClientRects()[0];
      if (!rect) {
        continue;
      }
      if (last && isNewLine(rect, last)) {
        parts.push({ piece: { node: piece.node, start: partStart, end: piece.start + i }, first, last });
        partStart = piece.start + i;
        first = null;
      }
      first = first || rect;
      last = rect;
    }
    parts.push({ piece: { node: piece.node, start: partStart, end: piece.end }, first, last });
    return parts;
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

  // * Plans a cut just after the last piece of a line, and not before the
  // * first piece of the next line. The space between them then goes to
  // * the next group, where it is at the start of a block and is not drawn.
  // * Left at the end of the line before, it could stand in front of the
  // * right edge of an inline element, such as its border, and make the line
  // * too long, so that it would break anew.
  // * When nothing but spaces is left after the cut in an inline element,
  // * the cut is moved out of that element, so that it does not make an
  // * empty copy of it, which would still show its border or background at
  // * the start of the next line.
  // * A line break of preformatted text is different: it is drawn where it
  // * stands, and at the start of a block it makes an empty line. So the cut
  // * goes just after it (see _findKeptLineBreak).
  // * Returns the place of the cut and the edges to fix on each inline
  // * element that the cut goes through (see _planEdges).
  _planCut(node, piece, nextPiece) {
    let container;
    let offset;
    if (piece.element) {
      container = piece.element.parentNode;
      offset = [...this._DOM.getChildNodes(container)].indexOf(piece.element) + 1;
    } else {
      const text = this._DOM.getNodeValue(piece.node).slice(piece.start, piece.end);
      container = piece.node;
      offset = piece.start + text.trimEnd().length;
    }

    const lineBreak = this._findKeptLineBreak(node, container, offset, nextPiece);
    lineBreak && ({ container, offset } = lineBreak);
    // * After a kept line break, the spaces left in the element are the
    // * indent of the next line, so the cut stays in front of them.
    const isNothingAfter = () => (lineBreak
      ? offset === (this._DOM.isTextNode(container)
        ? this._DOM.getNodeValue(container).length
        : this._DOM.getChildNodes(container).length)
      : this._isBlankAfter(container, offset));

    while (container !== node && isNothingAfter()) {
      const parent = container.parentNode;
      offset = [...this._DOM.getChildNodes(parent)].indexOf(container) + 1;
      container = parent;
    }

    // * The inline elements that the cut goes through, from the outside in.
    const cutElements = [];
    for (let el = container; el !== node; el = el.parentNode) {
      this._DOM.isElementNode(el) && cutElements.unshift(el);
    }

    return { container, offset, edges: cutElements.map(el => this._planEdges(el)) };
  }

  // * Looks from the place (container, offset) to the next piece for the
  // * first line break that the styles keep (white-space: pre, pre-wrap,
  // * pre-line, break-spaces). Returns the place just after it, or null when
  // * the line ends by the width of the block. An empty line of the source
  // * stays at the start of the next group, as its second line break does.
  _findKeptLineBreak(node, container, offset, nextPiece) {
    const next = nextPiece.node || nextPiece.element;
    let current = this._DOM.isTextNode(container)
      ? container
      : this._DOM.getChildNodes(container)[offset] || this._nodeAfter(node, container);

    while (current) {
      if (this._DOM.isTextNode(current)) {
        const from = current === container ? offset : 0;
        const to = current === next ? nextPiece.start : undefined;
        const index = this._DOM.getNodeValue(current).slice(from, to).indexOf('\n');
        if (index >= 0 && this._keepsLineBreaks(current.parentNode)) {
          return { container: current, offset: from + index + 1 };
        }
      }
      if (current === next) {
        return null;
      }
      current = current.firstChild || this._nodeAfter(node, current);
    }
    return null;
  }

  // * The node that follows the given one and all its content, inside root.
  _nodeAfter(root, node) {
    for (let current = node; current !== root; current = current.parentNode) {
      if (current.nextSibling) {
        return current.nextSibling;
      }
    }
    return null;
  }

  _keepsLineBreaks(element) {
    return /^(pre|break-spaces)/.test(this._DOM.getComputedStyle(element).whiteSpace);
  }

  // * Where a line breaks inside an inline element, the browser draws the
  // * element in two fragments, and the cut makes two elements of them. The
  // * edges at the cut must stay as the fragments had them, or the line
  // * changes its length and breaks anew:
  // * - with box-decoration-break: slice (the default), a fragment has no
  // *   padding, border or margin at the break, so the part before the cut
  // *   loses them at its end, and the copy after the cut at its start;
  // * - with box-decoration-break: clone, each fragment has them all, but
  // *   the browser does not count those at the end of the line, so the
  // *   part before the cut keeps them drawn and takes no room for them.
  _planEdges(element) {
    const style = this._DOM.getComputedStyle(element);
    const decoration = style.boxDecorationBreak || style.webkitBoxDecorationBreak;
    const end = ['paddingInlineEnd', 'borderInlineEndWidth', 'marginInlineEnd'].map(key => parseFloat(style[key]) || 0);
    const start = ['paddingInlineStart', 'borderInlineStartWidth', 'marginInlineStart'].map(key => parseFloat(style[key]) || 0);

    if (decoration === 'clone') {
      const room = end[0] + end[1];
      return {
        element,
        before: room ? { marginInlineEnd: `${-room}px` } : null,
        after: null,
      };
    }
    return {
      element,
      before: end.some(Boolean) ? { paddingInlineEnd: '0', borderInlineEndWidth: '0', marginInlineEnd: '0' } : null,
      after: start.some(Boolean) ? { paddingInlineStart: '0', borderInlineStartWidth: '0', marginInlineStart: '0' } : null,
    };
  }

  // * A line is aligned by text-align, and the last line of a block, or a
  // * line that ends with a BR, by text-align-last. Each group is a block,
  // * so its last line would take text-align-last, and in justified text it
  // * would not be stretched any more. So a group that does not end the
  // * paragraph or a BR is given the alignment of a line in the middle.
  // * Returns the text-align-last of each group, or nothing to leave it as
  // * it is.
  _planAlignLast(node, pieces, groupStarts) {
    const style = this._DOM.getComputedStyle(node);
    if (style.textAlign !== 'justify' && style.textAlignLast === 'auto') {
      return [];
    }
    const middle = style.textAlign === 'justify' ? 'justify' : 'auto';
    return groupStarts.map((start, index) => {
      const next = groupStarts[index + 1];
      if (next === undefined) return null;
      const last = pieces[next - 1];
      const endsWithBR = last.element && this._DOM.getElementTagName(last.element) === 'BR';
      return endsWithBR ? null : middle;
    });
  }

  // * Cuts the content of the node into groups of lines, from the last cut
  // * to the first, so that the places of the cuts before it stay valid.
  // * Everything before the first cut goes into the first group.
  _cutIntoGroups(node, cuts) {
    const range = document.createRange();
    const groups = [];

    for (let i = cuts.length; i >= 0; i--) {
      range.setEnd(node, this._DOM.getChildNodes(node).length);
      const cut = cuts[i - 1];
      cut ? range.setStart(cut.container, cut.offset) : range.setStart(node, 0);

      const content = range.extractContents();

      // * The inline elements that the cut goes through stay with the part
      // * before the cut, and the browser makes copies of them for the part
      // * after it. The copies are the first element of each level of the
      // * cut content, from the outside in.
      if (cut) {
        let copy = content.firstChild;
        for (const { element, before, after } of cut.edges) {
          this._node.copyMarksToClone(element, copy);
          before && Object.assign(element.style, before);
          after && Object.assign(copy.style, after);
          copy = copy.firstChild;
        }
      }

      const group = this._node.createTextGroup();
      this._DOM.insertAtEnd(group, content);
      groups.unshift(group);
    }

    this._DOM.insertAtEnd(node, ...groups);
    return groups;
  }

  _isBlankAfter(container, offset) {
    if (this._DOM.isTextNode(container)) {
      return !this._DOM.getNodeValue(container).slice(offset).trim();
    }
    return [...this._DOM.getChildNodes(container)].slice(offset).every(
      child => this._DOM.isTextNode(child) ? !this._DOM.getNodeValue(child).trim() : !this._DOM.isElementNode(child)
    );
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
