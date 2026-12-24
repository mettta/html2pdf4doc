import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import ScrollLock from '../../src/scrollLock.js';

// * The lock holds the scroll of the page while the library measures it
// * (see scrollLock.js). jsdom does not scroll, so the window here keeps
// * its scroll itself and sends the scroll event as a browser does.
function makeWindow({ style = null, x = 0, y = 0 } = {}) {
  const { window } = new JSDOM('<html><body></body></html>');
  if (style !== null) window.document.documentElement.setAttribute('style', style);
  const listeners = [];
  const fake = {
    document: window.document,
    scrollX: x,
    scrollY: y,
    scrollTo(nextX, nextY) {
      fake.scrollX = nextX;
      fake.scrollY = nextY;
    },
    addEventListener(type, listener) { listeners.push(listener); },
    removeEventListener(type, listener) { listeners.splice(listeners.indexOf(listener), 1); },
    // * A scroll made by someone else: a script of the page, the reader.
    scrollBySomeoneElse(nextX, nextY) {
      fake.scrollTo(nextX, nextY);
      [...listeners].forEach(listener => listener());
    },
    listeners,
  };
  return fake;
}

describe('ScrollLock', () => {
  it('holds the page at its top, and the reader cannot scroll it', () => {
    const window = makeWindow({ y: 300 });
    new ScrollLock(window).lock();
    expect([window.scrollX, window.scrollY]).to.deep.equal([0, 0]);
    // * The values only: jsdom does not keep the priority (!important).
    const style = window.document.documentElement.style;
    expect(style.getPropertyValue('overflow')).to.equal('hidden');
    expect(style.getPropertyValue('overflow-anchor')).to.equal('none');
  });

  it('undoes a scroll made by someone else while it is locked', () => {
    const window = makeWindow();
    new ScrollLock(window).lock();
    window.scrollBySomeoneElse(0, 900);
    expect(window.scrollY).to.equal(0);
  });

  it('lets the library move the page, and holds it there', () => {
    const window = makeWindow();
    const lock = new ScrollLock(window).lock();
    lock.scrollTo(0, 5000);
    window.scrollBySomeoneElse(0, 900);
    expect(window.scrollY).to.equal(5000);
  });

  it('gives back the style attribute and the scroll as they were', () => {
    const window = makeWindow({ style: 'color: red; overflow: scroll', y: 300 });
    const lock = new ScrollLock(window).lock();
    lock.scrollTo(0, 5000);
    lock.release();
    expect(window.document.documentElement.getAttribute('style')).to.equal('color: red; overflow: scroll');
    expect(window.scrollY).to.equal(300);
    expect(window.listeners).to.deep.equal([]);
    window.scrollBySomeoneElse(0, 900);
    expect(window.scrollY).to.equal(900);
  });

  it('leaves no style attribute on a page that had none', () => {
    const window = makeWindow();
    const lock = new ScrollLock(window).lock();
    lock.release();
    expect(window.document.documentElement.hasAttribute('style')).to.equal(false);
  });
});
