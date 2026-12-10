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

const texts = node => [...node.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent);
const ids = node => [...node.children].map(child => child.id);

describe('cloneAndCleanOutsideRange', () => {
  it('keeps in a piece no text nodes from outside its range', () => {
    const { pre, line } = codeBlock();
    const first = cloneAndCleanOutsideRange(pre, null, line(2));
    expect(ids(first)).to.deep.equal(['line-1']);
    // * Only the white space before the first line, inside the range, stays.
    expect(texts(first)).to.deep.equal(['\n']);
  });

  it('keeps the white space after the last line in the last piece only', () => {
    const { pre, line } = codeBlock();
    const last = cloneAndCleanOutsideRange(pre, line(3), null);
    expect(ids(last)).to.deep.equal(['line-3']);
    expect(texts(last)).to.deep.equal(['\n    ']);
  });

  it('keeps a piece in the middle free of the white space around it', () => {
    const { pre, line } = codeBlock();
    const middle = cloneAndCleanOutsideRange(pre, line(2), line(3));
    expect(ids(middle)).to.deep.equal(['line-2']);
    expect(texts(middle)).to.deep.equal(['\n']);
  });
});
