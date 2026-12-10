import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import { cloneAndCleanOutsideRange } from '../../../src/node/modules/slicers.js';

// * A block of code as Pygments writes it: the lines are elements, and the
// * line break before the closing tag is a text node. In a PRE this white
// * space is drawn as one more line.
function codeBlock() {
  const { document } = new JSDOM('<pre id="code">\n<span id="line-1">a</span>\n<span id="line-2">b</span>\n<span id="line-3">c</span>\n    </pre>').window;
  const pre = document.getElementById('code');
  return { pre, line: n => document.getElementById(`line-${n}`) };
}

// * The function is a method of Node: it clones the root with the marks of
// * its elements (see cloneWithMarks), which these tests do not use.
const node = { cloneWithMarks: element => element.cloneNode(true) };

const texts = element => [...element.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent);
const ids = element => [...element.children].map(child => child.id);

describe('cloneAndCleanOutsideRange', () => {
  it('keeps in a piece no text nodes from outside its range', () => {
    const { pre, line } = codeBlock();
    const first = cloneAndCleanOutsideRange.call(node, pre, null, line(2));
    expect(ids(first)).to.deep.equal(['line-1']);
    // * Only the white space before the first line, inside the range, stays.
    expect(texts(first)).to.deep.equal(['\n']);
  });

  it('keeps the white space after the last line in the last piece only', () => {
    const { pre, line } = codeBlock();
    const last = cloneAndCleanOutsideRange.call(node, pre, line(3), null);
    expect(ids(last)).to.deep.equal(['line-3']);
    expect(texts(last)).to.deep.equal(['\n    ']);
  });

  it('keeps a piece in the middle free of the white space around it', () => {
    const { pre, line } = codeBlock();
    const middle = cloneAndCleanOutsideRange.call(node, pre, line(2), line(3));
    expect(ids(middle)).to.deep.equal(['line-2']);
    expect(texts(middle)).to.deep.equal(['\n']);
  });
});

describe('cloneWithMarks', () => {
  // * A Node-like object with a store of marks, as in MarkStore.
  function nodeWithMarks() {
    const marks = new WeakMap();
    return {
      hasMark: (element, key) => Boolean(marks.get(element)?.has(key)),
      getMark: (element, key) => marks.get(element)?.get(key),
      setMark: (element, key, value = true) => {
        if (!marks.has(element)) marks.set(element, new Map());
        marks.get(element).set(key, value);
      },
    };
  }

  it('copies the marks that tell what an element is, on the element and inside it', async () => {
    const { cloneWithMarks } = await import('../../../src/node/markers/api.js');
    const { document } = new JSDOM('<div id="cell"><h3 id="title">T</h3><p><img id="image"></p></div>').window;
    const marks = nodeWithMarks();
    const cell = document.getElementById('cell');
    marks.setMark(cell, 'noBreak');
    marks.setMark(document.getElementById('title'), 'noHanging');
    marks.setMark(document.getElementById('image'), 'noScale');
    marks.setMark(document.getElementById('image'), 'slice');

    const clone = cloneWithMarks.call(marks, cell);
    expect(marks.hasMark(clone, 'noBreak')).to.equal(true);
    expect(marks.hasMark(clone.querySelector('#title'), 'noHanging')).to.equal(true);
    expect(marks.hasMark(clone.querySelector('#image'), 'noScale')).to.equal(true);
    // * A mark of the role of the element itself does not follow its copy.
    expect(marks.hasMark(clone.querySelector('#image'), 'slice')).to.equal(false);
  });
});
