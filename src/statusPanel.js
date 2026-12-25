import { PROGRESS_EVENT } from './progress.js';
import { getPageAnchorId } from './preview.js';

// The status panel: a small panel on the screen that shows what the library
// is doing and how it ended.
// - While the library works, it shows the stage and the progress of the
//   layout and of the preview (see progress.js).
// - At the end, it shows the number of pages and the time, and the issues,
//   if there were any: the layout issues (see journal/layoutIssues.js) and
//   the resources that did not load (see preprocess.js).
// - If the work fails, it shows why.
// The panel can be closed, and it is never printed.
//
// Where it is shown is set with the statusPanel option:
// - 'popup' (the default): a panel at the bottom right of the window;
// - a CSS selector: inside that element, for a page that has a place for
//   it, such as a toolbar. The element must be outside the content that is
//   laid out, or the panel would be laid out with the content;
// - 'none' or false: no panel.
//
// The popup is added to the <html> element, after <body>: the layout moves
// the content of <body> into its own flow, and the panel must stay out of
// it. The root of the layout is not a place for it either: the root has
// z-index 1, so anything of the page outside it with a higher z-index, such
// as a toolbar or the preloader, would cover the panel; and the root is
// hidden until the preview. An element after <body> is allowed in the DOM
// and shown by the browsers, though the HTML parser never makes one.
//
// The look of the panel is kept in a shadow root, so that the styles of the
// document and of the panel do not affect each other. The styles of the
// document still reach the panel element itself, for example a rule for
// `*` or `html > *`, and through it the text inside, which inherits font,
// color and direction. A guard for chosen properties is not enough: any
// property left out, such as contain or zoom, gets through. So the style
// attribute of the panel element first resets all properties with
// `all: initial !important`, and then sets the few it needs, also with
// !important. An !important declaration in a style attribute is stronger
// than any rule of a style sheet, including the :host rules of the shadow
// root; so the look of the text is set on the elements inside, not on
// :host.
//
// A page saved from the browser keeps the panel element, without its
// shadow root, and the HTML parser moves it into <body> when the copy is
// opened. So old panels are removed first, even when no new panel is
// added.

const PANEL_TAG = 'html2pdf4doc-status-panel';

// * The bar shows the layout, the long stage of the work: a light blue fill
// * grows to the end of the bar. The preview is short, often shorter than
// * the time between two pauses (see progress.js), so it does not get a
// * share of the bar: when it takes long enough to be seen, a dark blue
// * fill grows over the light one, on the same bar. So the bar always comes
// * to its end with the layout, and the dark fill shows that the work still
// * goes on.
// LEGACY(one-bar-share): the layout filled this share of the bar, and the
// preview the rest. The layout takes almost all of the time, so the bar
// crept to this share and then jumped to the end. Not used; kept for
// reference.
// const LAYOUT_SHARE_OF_BAR = 0.3;

export default class StatusPanel {
  /**
   * @param {Object} params
   * @param {Object} params.config
   * @param {Document} params.document
   */
  constructor({ config, document }) {
    this._document = document;
    this._placement = config.statusPanel;
    this._host = null;
  }

  /**
   * Adds the panel to the page. Does nothing when the panel is turned off,
   * or when the element for it is not found.
   */
  create() {
    this._document.querySelectorAll(PANEL_TAG).forEach(oldPanel => oldPanel.remove());
    if (!this._placement || this._placement === 'none') return;
    const isPopup = this._placement === 'popup';
    const zone = isPopup ? this._document.documentElement : this._document.querySelector(this._placement);
    if (!zone) {
      console.warn(`[HTML2PDF4DOC] The element for the status panel is not found: ${this._placement}`);
      return;
    }

    this._host = this._document.createElement(PANEL_TAG);
    this._host.setAttribute('placement', isPopup ? 'popup' : 'zone');
    this._host.setAttribute('style', hostStyle(isPopup));
    const shadow = this._host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>${css()}</style>
      <div class="panel">
        <div class="header">
          <span class="title">html2pdf4doc</span>
          <button class="close" type="button" aria-label="Close">&times;</button>
        </div>
        <div class="text"></div>
        <div class="bar"><div class="fill layout"></div><div class="fill preview"></div></div>
        <ul class="issues"></ul>
      </div>`;
    this._text = shadow.querySelector('.text');
    this._bar = shadow.querySelector('.bar');
    this._layoutFill = shadow.querySelector('.fill.layout');
    this._previewFill = shadow.querySelector('.fill.preview');
    this._issues = shadow.querySelector('.issues');
    shadow.querySelector('.close').addEventListener('click', () => this.close());
    zone.append(this._host);

    this._onProgress = (event) => this._showProgress(event.detail);
    this._document.addEventListener(PROGRESS_EVENT, this._onProgress);
  }

  close() {
    this._document.removeEventListener(PROGRESS_EVENT, this._onProgress);
    this._host?.remove();
    this._host = null;
  }

  /**
   * Shows a stage whose progress is not known, such as the wait for the
   * resources of the page. The bar is empty, and a soft gray shade flows
   * across it, to show that the work has started; nothing on it looks like
   * a share done. The blue fill grows from the first step of the layout.
   *
   * @param {string} text
   */
  showStage(text) {
    if (!this._host) return;
    this._text.textContent = text;
    this._bar.hidden = false;
    this._bar.classList.add('waiting');
    this._layoutFill.style.width = '0';
    this._previewFill.style.width = '0';
  }

  /**
   * Shows how the work ended: the number of pages, the time and the issues.
   *
   * @param {Object} params
   * @param {number} params.pageCount
   * @param {number} params.seconds
   * @param {Object[]} [params.layoutIssues] - see journal/layoutIssues.js
   * @param {Object[]} [params.resourceIssues] - see preprocess.js
   */
  showResult({ pageCount, seconds, layoutIssues = [], resourceIssues = [] }) {
    if (!this._host) return;
    this._document.removeEventListener(PROGRESS_EVENT, this._onProgress);
    const issueCount = layoutIssues.length + resourceIssues.length;
    this._text.textContent = `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}, ${describeTime(seconds)}`
      + (issueCount ? `, ${issueCount} ${issueCount === 1 ? 'issue' : 'issues'}:` : '');
    this._bar.hidden = true;
    this._issues.replaceChildren(
      ...resourceIssues.map(issue => this._issueItem(describeResourceIssue(issue))),
      ...layoutIssues.map(issue => this._layoutIssueItem(issue)),
    );
    this._host.setAttribute('result', issueCount ? 'issues' : 'success');
  }

  /**
   * Shows that the page was laid out before, for example a copy saved after
   * the layout, and is shown as it is.
   *
   * @param {number|null} pageCount
   */
  showAlreadyLaidOut(pageCount) {
    if (!this._host) return;
    this._document.removeEventListener(PROGRESS_EVENT, this._onProgress);
    const pages = pageCount ? `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}, ` : '';
    this._text.textContent = `${pages}laid out before this copy was saved. It is shown as it is.`;
    this._bar.hidden = true;
    this._host.setAttribute('result', 'success');
  }

  /**
   * Shows that the work failed.
   *
   * @param {string} text
   */
  showFailure(text) {
    if (!this._host) return;
    this._document.removeEventListener(PROGRESS_EVENT, this._onProgress);
    this._text.textContent = text;
    this._bar.hidden = true;
    this._host.setAttribute('result', 'failure');
  }

  // * A step of the preview also fills the bar with the layout: the layout
  // * has ended by then, and its last step may not have been drawn.
  _showProgress({ stage, percent, page, pageCount }) {
    if (!this._host) return;
    if (stage === 'preview') {
      this._text.textContent = `Building the preview: page ${page} of ${pageCount}`;
      this._setProgress(this._layoutFill, 100);
      this._setProgress(this._previewFill, 100 * page / pageCount);
    } else {
      this._text.textContent = `Laying out the pages: ${Math.round(percent)}%, page ${page}`;
      this._setProgress(this._layoutFill, percent);
    }
  }

  _setProgress(fill, percent) {
    this._bar.hidden = false;
    this._bar.classList.remove('waiting');
    fill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  }

  _issueItem(text) {
    const item = this._document.createElement('li');
    item.textContent = text;
    return item;
  }

  // * An issue on a known page starts with a link to that page (see
  // * getPageAnchorId in preview.js).
  _layoutIssueItem({ page, message }) {
    if (!page) return this._issueItem(message);
    const item = this._document.createElement('li');
    const link = this._document.createElement('a');
    link.href = `#${getPageAnchorId(page)}`;
    link.textContent = `Page ${page}`;
    item.append(link, `: ${message}`);
    return item;
  }
}

// * The style attribute of the panel element: all properties reset, then
// * the ones that place and show it, all with !important (see the notes at
// * the top of the file). `all` does not reset direction, so it is set here.
function hostStyle(isPopup) {
  const properties = {
    all: 'initial',
    direction: 'ltr',
    display: 'block',
    ...(isPopup
      ? {
        position: 'fixed',
        right: '16px',
        bottom: '16px',
        'z-index': '2147483647',
        width: 'min(360px, calc(100vw - 32px))',
      }
      : {}),
  };
  return Object.entries(properties).map(([name, value]) => `${name}: ${value} !important;`).join(' ');
}

function describeTime(seconds) {
  return seconds < 1 ? `${Math.round(seconds * 1000)} ms` : `${seconds.toFixed(1)} s`;
}

function describeResourceIssue({ status, tag, element }) {
  const source = element?.currentSrc || element?.getAttribute?.('src')
    || element?.getAttribute?.('href') || element?.getAttribute?.('data') || '';
  const what = status === 'timeout' ? 'did not load in time' : 'could not be loaded';
  return `${tag || 'A resource'} ${what}${source ? `: ${source}` : ''}`;
}

// * The class names are short and plain, such as .panel or .text: they are
// * safe, because they live in the shadow root of the panel. The style sheets
// * of the document do not match the elements in it, and the rules here do
// * not match anything outside it.
// *
// * The panel is never printed. The rule that hides it is inside the shadow
// * root, where the styles of the document do not reach. A rule for the
// * panel element itself would not work: its style attribute sets
// * display: block !important, which is stronger than any style sheet. With
// * its content hidden, the element has no height and prints nothing.
function css() {
  return `
    @media print {
      .panel {
        display: none;
      }
    }
    .panel {
      font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #1f2328;
      text-align: left;
      /* * A long word with no place to break, such as the address of a
         * resource that did not load, is broken anywhere, so that it does
         * not widen the panel. Other text breaks between words as usual. */
      overflow-wrap: anywhere;
      background: #ffffff;
      border: 1px solid #d0d7de;
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
      padding: 10px 12px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;
    }
    .title {
      font-weight: 600;
      color: #57606a;
    }
    .close {
      border: none;
      background: none;
      font-size: 18px;
      line-height: 1;
      color: #57606a;
      cursor: pointer;
      padding: 0 2px;
    }
    .bar {
      position: relative;
      height: 4px;
      margin-top: 8px;
      background: #eaeef2;
      border-radius: 2px;
      overflow: hidden;
    }
    .bar[hidden] { display: none; }
    /* * The width of a fill is not animated: the browser draws the page
       * only in the pauses of the layout (see progress.js), so an animation
       * would show only its start there, and the bar would always be a step
       * behind. */
    .fill {
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      width: 0;
    }
    .fill.layout { background: #54aeff; }
    .fill.preview { background: #0969da; }
    .bar.waiting {
      background: linear-gradient(90deg, #eaeef2 0%, #c8cfd6 50%, #eaeef2 100%);
      background-size: 200% 100%;
      animation: html2pdf4doc-waiting 1.6s ease-in-out infinite;
    }
    @keyframes html2pdf4doc-waiting {
      from { background-position: 100% 0; }
      to { background-position: -100% 0; }
    }
    .issues {
      margin: 6px 0 0;
      padding: 0 0 0 18px;
      max-height: 50vh;
      overflow: auto;
    }
    .issues:empty { display: none; }
    .issues li { margin: 2px 0; color: #9a6700; }
    .issues a { color: inherit; font-weight: 600; }
    :host([result="failure"]) .text { color: #cf222e; }
  `;
}
