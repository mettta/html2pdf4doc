// The progress of the layout, for a progress bar on the page or in the tool
// that calls the library, such as html2pdf4doc_python.
//
// The layout runs as one long piece of JavaScript. While it runs, the
// browser does not redraw the page and sends nothing outside: a message
// written to the console reaches Selenium only when the piece ends. So the
// layout pauses for a moment from time to time (see pauseIfDue): in the
// pause the browser redraws the page and sends out what is waiting.
//
// The stages tell their progress:
// - layout: when a new page is registered, the share of the content flow
//   above the bottom of that page (see Pages). A table or a grid finds all
//   its parts before the pages are registered: each new part counts as one
//   more page, so that the progress goes on inside a long table too
//   (see _startPartAt in rowSplitter.js);
// - preview: when a page is built, its number and the number of pages
//   (see Preview).
// At the end of each stage, its last step is sent at once (see
// layoutEnded and previewEnded in App).
// Each step is sent as the PROGRESS_EVENT on the document, and, not more
// often than once in consoleInterval, written to the console with
// console.info, for a tool that reads the console of the browser.

export const PROGRESS_EVENT = 'html2pdf4doc:progress';

export default class Progress {
  /**
   * @param {Object} params
   * @param {Document} params.document - the document the events are sent on
   * @param {number} [params.pauseInterval] - the least time between two
   *   pauses, in ms: steps that come more often wait for the next pause
   * @param {number} [params.consoleInterval] - the least time between two
   *   messages in the console, in ms
   */
  constructor({ document, pauseInterval = 250, consoleInterval = 1000 }) {
    this._document = document;
    // * A pause costs a few milliseconds: in it the browser does its own
    // * work on the large document, such as styles and drawing. So the cost
    // * of the progress depends on how often the layout pauses, not on the
    // * async code it needs. Measured on documents of 500 to 800 pages
    // * (see docs/developer/PROGRESS.md), the layout takes longer by:
    // * - pauses every 50 ms: 6 to 30%;
    // * - every 250 ms: 0 to 7%, and a progress bar moves 4 times a second;
    // * - every 1000 ms: no cost seen, but a progress bar moves in jumps.
    // * 250 ms is the default: a smooth bar for a small cost.
    this._pauseInterval = pauseInterval;
    // * Called when the layout goes on after a pause, before it measures
    // * again: the page may have been scrolled in the pause, and the lock of
    // * the scroll puts it back (see scrollLock.js and App).
    this.afterPause = null;
    this._consoleInterval = consoleInterval;
    this._lastStep = null;
    this._hasNewStep = false;
    this._lastPauseTime = now();
    this._lastConsoleTime = -Infinity;
    // * A pause through a message to itself: unlike setTimeout, it is not
    // * made longer by the browser, and unlike requestAnimationFrame, it
    // * also comes in a tab that is not visible.
    this._channel = new MessageChannel();
  }

  /**
   * The layout starts: the numbers its progress is measured by.
   *
   * @param {Object} params
   * @param {number} params.contentHeight - the height of the content flow
   *   before the layout
   * @param {number} params.pageHeight - the height of a page
   */
  startLayout({ contentHeight, pageHeight }) {
    this._contentHeight = contentHeight;
    this._pageHeight = pageHeight;
    this._lastPage = 0;
    this._lastPageBottom = 0;
    this._partsAfterLastPage = 0;
    this._layoutPercent = 0;
    this._layoutPage = 0;
  }

  /**
   * A page is registered.
   *
   * @param {Object} params
   * @param {number} params.page - its number
   * @param {number} params.pageBottom - its bottom in the content flow
   */
  pageRegistered({ page, pageBottom }) {
    this._lastPage = page;
    this._lastPageBottom = pageBottom;
    this._partsAfterLastPage = 0;
    this._layoutStep();
  }

  /**
   * A table or a grid starts a new part, before its pages are registered.
   * The part is counted as one more page after the last one registered.
   */
  partStarted() {
    this._partsAfterLastPage += 1;
    this._layoutStep();
  }

  /**
   * A page of the preview is built.
   *
   * @param {Object} params
   * @param {number} params.page - its number
   * @param {number} params.pageCount - the number of pages
   */
  pageBuilt({ page, pageCount }) {
    this._step({ stage: 'preview', page, pageCount });
  }

  /**
   * The layout has ended. Its last step says 100% and the number of pages:
   * the steps on the way are estimates, which stop at 99% (see
   * _layoutStep).
   *
   * @param {Object} params
   * @param {number} params.pageCount
   */
  layoutEnded({ pageCount }) {
    this._step({ stage: 'layout', percent: 100, page: pageCount });
    this._sendLastStep();
  }

  /**
   * The preview has ended: its last step, the last page, is sent.
   */
  previewEnded() {
    this._sendLastStep();
  }

  // * The end of a stage is sent at once, and always written to the
  // * console. A step waits for the next pause (see pauseIfDue), and the
  // * steps of the last moments of a stage have no pause after them: without
  // * this, the progress would never show that a stage is done. No pause is
  // * made here: the next stage pauses soon, or the work ends.
  _sendLastStep() {
    if (!this._hasNewStep) return;
    this._lastConsoleTime = -Infinity;
    this._send(this._lastStep);
  }

  // * The progress never goes back: the parts of a table are counted as
  // * pages when they are found (see partStarted) and again when the pages
  // * are registered, and the estimate of a part may be ahead of its page.
  _layoutStep() {
    if (!(this._contentHeight > 0)) return;
    const position = this._lastPageBottom + this._partsAfterLastPage * this._pageHeight;
    const percent = Math.min(99, 100 * position / this._contentHeight);
    this._layoutPercent = Math.max(this._layoutPercent, percent);
    this._layoutPage = Math.max(this._layoutPage, this._lastPage + this._partsAfterLastPage);
    this._step({ stage: 'layout', percent: this._layoutPercent, page: this._layoutPage });
  }

  // * Records a step. It is sent at the next pause.
  _step(step) {
    this._lastStep = step;
    this._hasNewStep = true;
  }

  /**
   * Sends the last step and pauses, when there is a new step and the last
   * pause was long enough ago. Returns a promise to wait for, or null when
   * there is nothing to do, so that the caller does not wait without need.
   *
   * @returns {Promise<void>|null}
   */
  pauseIfDue() {
    if (!this._hasNewStep || now() - this._lastPauseTime < this._pauseInterval) {
      return null;
    }
    this._send(this._lastStep);
    return this._pause();
  }

  /**
   * Pauses at once, so that the browser draws what was changed on the page,
   * such as a new stage in the status panel (see App).
   *
   * @returns {Promise<void>}
   */
  pauseNow() {
    return this._pause();
  }

  _send(step) {
    this._hasNewStep = false;
    this._document.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { ...step } }));
    if (now() - this._lastConsoleTime >= this._consoleInterval) {
      this._lastConsoleTime = now();
      console.info(`[HTML2PDF4DOC] Progress: ${describe(step)}`);
    }
  }

  _pause() {
    return new Promise(resolve => {
      this._channel.port1.onmessage = () => {
        this._lastPauseTime = now();
        this.afterPause?.();
        resolve();
      };
      this._channel.port2.postMessage(null);
    });
  }
}

function describe({ stage, percent, page, pageCount }) {
  if (pageCount) {
    return `${stage} ${page} of ${pageCount}`;
  }
  return `${stage} ${Math.round(percent)}% (page ${page})`;
}

function now() {
  return performance.now();
}
