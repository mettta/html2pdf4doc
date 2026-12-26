// * OBJECT and EMBED elements show another resource in their box: an SVG
// * picture, an HTML page, an image. The layout must measure them with their
// * content loaded, because an OBJECT or an EMBED without a set size takes
// * the size of its content (an SVG of 200 by 100 px), and the default size
// * of 300 by 150 px while the content loads.
// *
// * The layout moves the content of the page into its own elements
// * (DOM.moveContent in layout.js), and an OBJECT or an EMBED that is taken
// * out of the document and put back loads its content again. Whatever
// * happened to its first loading, the library waits for this second one.
// * It must listen for its events from before the move: the second loading
// * of a local file ends in a few milliseconds, before any later code could
// * start to listen.
// *
// * What the browser tells about the second loading (Chrome, checked with
// * local files):
// * - an OBJECT with a page or an SVG picture (it has a nested window) and
// *   an EMBED fire "load"; an EMBED fires "load" even when its resource is
// *   missing, so a missing EMBED resource is not reported;
// * - an OBJECT with an image fires "load" or "error";
// * - an OBJECT whose page or SVG picture fails to load fires nothing. It
// *   shows its fallback content (its children) instead, or nothing when it
// *   has no children. This is seen in its box (see _isFailedObject), and
// *   the box changes its size when the OBJECT turns to its fallback, so a
// *   ResizeObserver tells when to look at it again.
// * The first loading cannot tell this in advance: when the window has
// * loaded, an OBJECT that is going to fail may still have its nested window.
// *
// * An IFRAME also loads its page again after the move, but its size never
// * depends on its page, so the layout does not wait for it.

export default class ObjectsAndEmbeds {

  constructor(DOM) {
    this._DOM = DOM;
    this._entries = [];
  }

  // * Starts to listen for the second loading. It must be called right
  // * before the layout moves the content, in the same task of the browser:
  // * then no event can come in between, and the first event after this
  // * call belongs to the second loading.
  watch(rootElement) {
    if (!rootElement) {
      return;
    }
    this._entries = [...rootElement.querySelectorAll('object[data], embed[src]')]
      // * An element without a box (display: none, or inside such an
      // * element) does not take part in the layout.
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => ({
        element,
        event: new Promise((resolve) => {
          element.addEventListener('load', () => resolve('load'), { once: true });
          element.addEventListener('error', () => resolve('error'), { once: true });
        }),
      }));
  }

  // * Returns a promise for each watched element. It resolves when the second
  // * loading of the element ends: with its event, or, for an OBJECT, when it
  // * shows its fallback content. markStatus(element, status) is called with
  // * 'error' or 'timeout'.
  settle(timeoutMs, withTimeout, markStatus) {
    return this._entries.map(({ element, event }) => {
      const { ended, stop } = this._isObject(element)
        ? this._objectEnded(element, event)
        : { ended: event, stop: () => {} };
      const marked = ended.then((result) => {
        if (result === 'error' || result === 'fallback') {
          markStatus(element, 'error');
        }
      });
      return withTimeout(marked, timeoutMs, () => {
        stop();
        markStatus(element, 'timeout');
      });
    });
  }

  _isObject(element) {
    return this._DOM.getElementTagName(element) === 'OBJECT';
  }

  _objectEnded(element, event) {
    if (this._isFailedObject(element)) {
      return { ended: Promise.resolve('fallback'), stop: () => {} };
    }
    let stop;
    const fallback = new Promise((resolve) => {
      const observer = new ResizeObserver(() => {
        if (this._isFailedObject(element)) {
          resolve('fallback');
        }
      });
      observer.observe(element);
      // * The observer is not needed after the end, nor after the timeout.
      stop = () => {
        observer.disconnect();
        resolve('stopped');
      };
    });
    const ended = Promise.race([event, fallback]);
    ended.finally(stop);
    return { ended, stop };
  }

  // * An OBJECT shows either its resource or its fallback content. An OBJECT
  // * with a page or an SVG picture has a nested window, and an OBJECT with
  // * an image has the box of the image and does not draw its children. A
  // * failed OBJECT draws its children instead; when it has none, its box is
  // * empty, because its width and height attributes no longer apply.
  _isFailedObject(element) {
    if (element.contentWindow) {
      return false;
    }
    const children = this._DOM.document.createRange();
    children.selectNodeContents(element);
    const drawsChildren = children.getClientRects().length > 0;
    return drawsChildren || element.offsetWidth === 0;
  }
}
