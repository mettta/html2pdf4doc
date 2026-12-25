// The lock of the scroll of the page while the library measures it.
//
// The layout reads positions with getBoundingClientRect, in the coordinates
// of the window, and it pauses from time to time to show its progress (see
// progress.js). A position taken as a difference of two boxes read at the
// same moment does not depend on the scroll. But the scroll can still
// change what is measured:
// - an element with `position: sticky` stands in another place when the
//   page is scrolled;
// - a script of the page may change the document when the page is
//   scrolled, in a pause of the layout;
// - CSS may depend on the scroll (animations with a scroll timeline);
// - the browser itself scrolls the page to keep in view what the reader
//   sees when the content above it changes (scroll anchoring), and the
//   layout changes the content all the time.
// So the page is scrolled to its top and held there while the library
// measures it: from the start of the layout to the end of the validator
// (see App). Everything is measured as at the top of the page, where a
// sticky element stands in its own place.
//
// The scroll is held in two ways:
// - the reader cannot scroll: `overflow: hidden` on the <html> element,
//   which the browser gives to the window; `overflow-anchor: none` stops
//   the scroll anchoring;
// - a scroll made by a script of the page, or by the browser, is undone:
//   on each scroll event the page goes back to where the lock holds it.
//   The browser sends the scroll event only with its next frame, and the
//   layout may go on before that, after a pause (a script of the page
//   runs only in a pause). So the layout also puts the page back itself
//   when it goes on after a pause (hold, see Progress).
//   The library moves the page itself only through scrollTo of the lock.
// The styles are set in the style attribute with !important, so that no
// rule of the document is stronger. At the end the style attribute and the
// scroll of the page are given back as they were.

export default class ScrollLock {
  /**
   * @param {Window} window
   */
  constructor(window) {
    this._window = window;
    this._html = window.document.documentElement;
    this._isLocked = false;
  }

  lock() {
    if (this._isLocked) return this;
    this._isLocked = true;
    this._savedScroll = { x: this._window.scrollX, y: this._window.scrollY };
    this._savedStyle = this._html.getAttribute('style');
    this._html.style.setProperty('overflow', 'hidden', 'important');
    this._html.style.setProperty('overflow-anchor', 'none', 'important');
    this._target = { x: 0, y: 0 };
    this._window.scrollTo(0, 0);
    this._onScroll = () => this.hold();
    this._window.addEventListener('scroll', this._onScroll);
    return this;
  }

  /**
   * Puts the page back where the lock holds it, if it was moved.
   */
  hold() {
    if (!this._isLocked) return;
    if (this._window.scrollX !== this._target.x || this._window.scrollY !== this._target.y) {
      this._window.scrollTo(this._target.x, this._target.y);
    }
  }

  /**
   * Moves the page while it is locked, for the library itself: the lock then
   * holds the page there.
   *
   * @param {number} x
   * @param {number} y
   */
  scrollTo(x, y) {
    if (this._isLocked) {
      this._target = { x, y };
    }
    this._window.scrollTo(x, y);
  }

  release() {
    if (!this._isLocked) return;
    this._isLocked = false;
    this._window.removeEventListener('scroll', this._onScroll);
    if (this._savedStyle === null) {
      this._html.removeAttribute('style');
    } else {
      this._html.setAttribute('style', this._savedStyle);
    }
    this._window.scrollTo(this._savedScroll.x, this._savedScroll.y);
  }
}
