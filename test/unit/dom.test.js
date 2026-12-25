import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import DocumentObjectModel from '../../src/DOM.js';
import { isReplacedElement } from '../../src/node/modules/media.js';

function setUp(html) {
  const dom = new JSDOM(`<html><body>${html}</body></html>`);
  const DOM = new DocumentObjectModel({ DOM: dom.window.document, config: { debugMode: false } });
  return { DOM, document: dom.window.document };
}

// * An attribute is asked by its name, or by a selector of the attribute in
// * brackets. Both give its value.
describe('DOM.getAttribute', () => {
  it('gives the value of an attribute asked by its name', () => {
    const { DOM, document } = setUp('<input type="image">');
    expect(DOM.getAttribute(document.querySelector('input'), 'type')).to.equal('image');
  });

  it('gives the value of an attribute asked by a selector in brackets', () => {
    const { DOM, document } = setUp('<input type="image">');
    expect(DOM.getAttribute(document.querySelector('input'), '[type]')).to.equal('image');
  });
});

// * An image input shows an image, like IMG: the layout takes it as media.
describe('isReplacedElement: an image input', () => {
  it('is a replaced element', () => {
    const { DOM, document } = setUp('<input type="image"><input type="text">');
    const node = { _DOM: DOM };
    const [image, text] = document.querySelectorAll('input');
    expect(isReplacedElement.call(node, image)).to.equal(true);
    expect(isReplacedElement.call(node, text)).to.equal(false);
  });
});
