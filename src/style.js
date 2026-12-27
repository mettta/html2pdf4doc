import SELECTOR, { withLegacySelector } from './selector.js';

export default class Style {

  constructor(config) {
    this.config = config;

    // TODO put SELECTOR here (use config for templates ID)


    // * parameters from the config were converted to pixels:
    this._printWidth = parseFloat(this.config.paperWidth);
    this._printLeft = parseFloat(this.config.printLeftMargin);
    this._printRight = parseFloat(this.config.printRightMargin);
    this._printContentWidth = `${this._printWidth - this._printLeft - this._printRight}px`;

    // * virtual param for preview
    this._flowPreviewPaddingBottom = '100px';

    // * safe space for the first / last element's border:
    // * The header and the footer of a page are covered with the color of the
    // * paper (their ::before), so that what goes past the body into them is
    // * hidden. The cover stops this far from the body, so that the border of
    // * the last element of the page, such as the bottom border of a table
    // * that ends at the bottom of the body, stays seen; and the same for the
    // * top border of the first element under the header.
    // * The space is limited to the height of the header or the footer
    // * (min(..., 100%)). Without a footer, the footer has no height, and a
    // * cover moved 2px down from it would lie 2px below the page chrome.
    // * With a bottom margin of 0, the page chrome fills the printable area,
    // * so these 2px went past it, and the printer added a page to every
    // * document (see docs/OVERFLOW.md).
    this._chromeBorderSafeSpace = '2px';

    // * establish a new block formatting context (BFC) so neighboring margins
    // * can't collapse into the element
    this._ensureBFC = `display: flow-root`;

    // *****
    this.charWidth = '10px'; // TODO get from calculations
  }

  create() {
    // TODO config {value, unit}

    return this._pageRule()
         + this._layoutStyles().screen
         + this._layoutStyles().print
         + this._chromeStyles().screen
         + this._chromeStyles().print
         + this._serviceElementsStyle().screen
         + this._serviceElementsStyle().print
         + this._cutEdgeStyle()
         + (this.config.debugMode ? this._testScreenOnlyStyle() : '');
  }

  _pageRule() {
    // Make sure that the print margins (set for @page)
    // are NO LARGER than the corresponding indents
    // used for the the printable area,
    // to avoid overfilling the printable area and the mismatch
    // between preview and the flow processed by paged media.
    // * When creating the config, they are reduced by up to 1 pixel for safety
    // * reasons, rounded down during conversion.

    // * 2 values: width then height
    const _size = `${this.config.paperWidth} ${this.config.paperHeight}`;

    // * In this way we allow content to be theoretically printed on the bottom margin.
    // * And we leave it up to the printer to decide whether to print there or not.
    // * And in this way we avoid extra blank pages when some pixel
    // * of the invisible lower margin does not "fit" in the area to be printed.
    const _marginBottom = 0; // *** instead of this.config.printBottomMargin

    return `@page {
  size: A4;
  size: ${_size};
  margin-left: ${this.config.printLeftMargin};
  margin-right: ${this.config.printRightMargin};
  margin-top: ${this.config.printTopMargin};
  margin-bottom: ${_marginBottom};
}`;
  }

  _layoutStyles() {

    const _rootDisplay = 'flow-root'; // * protection against unpredictability of margins
    const _rootPosition = 'relative'; // * for proper printable flow positioning
    const _rootZIndex = '1'; // * to compensate for possible BG in the parent node

    const screen = `
${SELECTOR.root} {
  --paper-color: ${this.config.paperColor};
  display: ${_rootDisplay};
  position: ${_rootPosition};
  z-index: ${_rootZIndex};
  width: ${this._printContentWidth};
  margin: 0 auto;
  font-size: ${this.config.printFontSize};
  padding-bottom: ${this._flowPreviewPaddingBottom};
}

${SELECTOR.contentFlow} {
  display: block;
}

${SELECTOR.paperFlow} {
  display: block;
  position: absolute;
  width: 100%;
  z-index: -1;
  padding-bottom: ${this._flowPreviewPaddingBottom};
  pointer-events: none;
}

${SELECTOR.overlayFlow} {
  display: block;
  position: absolute;
  width: 100%;
  z-index: 2147483647;
  padding-bottom: ${this._flowPreviewPaddingBottom};
  pointer-events: none;
}

${SELECTOR.virtualPaper} {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: minmax(min-content, max-content) minmax(min-content, max-content) 1fr minmax(min-content, max-content) minmax(min-content, max-content);
  place-items: stretch stretch;
  place-content: stretch stretch;
  width: ${this._printContentWidth};
  height: ${this.config.paperHeight};
  font-size: ${this.config.printFontSize};
}

${SELECTOR.virtualPaper}::before {
  position: absolute;
  content: '';
  width: ${this.config.paperWidth};
  height: ${this.config.paperHeight};
  left: -${this.config.printLeftMargin};
  background: var(--paper-color, white);
  box-shadow: rgba(0, 0, 0, 0.1) 2px 2px 12px 0px;
  z-index: -1;
}

${SELECTOR.pageChrome} {
  display: block;
  pointer-events: none;
}

${SELECTOR.pageBodySpacer} {
  display: block;
  pointer-events: none;
}

${SELECTOR.pageFooter},
${SELECTOR.pageHeader} {
  display: block;
  position: relative;
  pointer-events: auto;
}

${SELECTOR.pageFooter}::before,
${SELECTOR.pageHeader}::before {
  content: '';
  position: absolute;
  inset: 0;
  left: -10px;
  right: -10px;
  z-index: -1;
  background: var(--paper-color, white);
}

${SELECTOR.pageFooter}::before {
  top: min(${this._chromeBorderSafeSpace}, 100%);
}

${SELECTOR.pageHeader}::before {
  bottom: min(${this._chromeBorderSafeSpace}, 100%);
}

${SELECTOR.virtualPaperTopMargin} {
  display: block;
  height: ${this.config.printTopMargin};
}

${SELECTOR.virtualPaperBottomMargin} {
  display: block;
  height: ${this.config.printBottomMargin};
}

${SELECTOR.virtualPaperGap} {
  display: block;
  padding-top: ${this.config.virtualPagesGap};
}

${SELECTOR.contentFlowStart},
${SELECTOR.contentFlowEnd},
${SELECTOR.pageDivider},
${SELECTOR.runningSafety} {
  ${this._ensureBFC};
}
    `;

    const print = `
@media print {

  ${SELECTOR.root},
  ${SELECTOR.overlayFlow},
  ${SELECTOR.paperFlow} {
    padding: 0;
  }

  ${SELECTOR.paperFlow},
  ${SELECTOR.printHide} {
    display: none !important;
  }

  ${SELECTOR.printIgnore} {
    display: contents !important;
  }

  ${SELECTOR.virtualPaperTopMargin},
  ${SELECTOR.virtualPaperBottomMargin},
  ${SELECTOR.virtualPaperGap} {
    display: none !important;
  }

  ${SELECTOR.pageChrome},
  ${SELECTOR.frontpageElement},
  ${SELECTOR.pageBodySpacer} {
    break-inside: avoid;
  }
}
    `;

    return { screen, print }
  }

  _chromeStyles() {
    const screen = `
${SELECTOR.headerContent},
${SELECTOR.footerContent} {
  display: block;
  font-size: small;
}

${SELECTOR.headerContent} p,
${SELECTOR.footerContent} p {
  margin: 0;
}

${SELECTOR.headerContent} {
  padding-bottom: ${this.config.headerMargin};
  padding-top: 10px; /* for page numbers */
}

${SELECTOR.footerContent} {
  padding-top: ${this.config.footerMargin};
  min-height: 32px; /* for page numbers */
}

${SELECTOR.tocPageNumber} {
  min-width: 3ch;
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
}

/* The page numbers of a TOC are set after the layout of the pages. An empty
   box would be lower than the box with its number, and the content after it
   would move down once the numbers are set, past the pages already laid out.
   An invisible character of zero width gives the empty box the height of
   a line from the start. */
${SELECTOR.tocPageNumber}::before {
  content: '\\200B';
}

${withLegacySelector(SELECTOR.pageNumberRoot)} {
  display: flex;
  column-gap: 2px;
  position: absolute;
  right: 0;
  text-align: right;
  line-height: 1;
}

${withLegacySelector(`${SELECTOR.headerContent} ${SELECTOR.pageNumberRoot}`, SELECTOR.pageNumberRoot)} {
  top: 0;
}

${withLegacySelector(`${SELECTOR.footerContent} ${SELECTOR.pageNumberRoot}`, SELECTOR.pageNumberRoot)} {
  bottom: 0;
}
    `;

    const print = ``;

    return { screen, print }
  }

  _cutEdgeStyle() {
    return `
${SELECTOR.topCutPart} {
  margin-top: 0 !important;
}
${SELECTOR.bottomCutPart} {
  margin-bottom: 0 !important;
}
${SELECTOR.cleanTopCut} {
  margin-top: 0 !important;
  padding-top: 0 !important;
  border-top: none !important;
}
${SELECTOR.cleanBottomCut} {
  margin-bottom: 0 !important;
  padding-bottom: 0 !important;
  border-bottom: none !important;
}
    `;
  }

  _serviceElementsStyle() {

    const screen = `
.null {
  display: inline;
  padding: 0;
  margin: 0;
  font: 0;
  color: transparent;
  line-height: 0;
  border: none;
  outline: none;
  background: none;
  background-color: transparent;
}

${SELECTOR.word},
${SELECTOR.textNode},
${SELECTOR.textLine},
${SELECTOR.textGroup},
${SELECTOR.softToken},
${SELECTOR.neutral},
${SELECTOR.neutral} span {
  display: inline;
  padding: 0;
  margin: 0;
  font: inherit;
  color: inherit;
  line-height: inherit;
  background: none;
  background-color: transparent;
}

/* A long word may break anywhere, also where the text around it does not
   wrap (white-space: nowrap, or a cell of a table with nowrap): the word has
   no spaces, so white-space: normal changes nothing else in it. */
${SELECTOR.softToken} {
  overflow-wrap: anywhere;
  white-space: normal;
}

${SELECTOR.textGroup} {
  display: block;
}

/* A group of lines is a block, so it would take the indent of the first
   line of its paragraph for its own first line. Only the first group
   starts the paragraph: the other groups go on from a line in the middle
   of it, and an indent there would move the words and break the lines
   anew. */
${SELECTOR.textGroup} ~ ${SELECTOR.textGroup} {
  text-indent: 0;
}

${SELECTOR.complexTextBlock} {
  display: block;
}

${SELECTOR.complexTextBlock} ${SELECTOR.complexTextBlock} {
  display: inline;
}

${SELECTOR.printPageBreak} {
  ${this._ensureBFC};
}

${SELECTOR.printForcedPageBreak} {
  display: block;
  visibility: hidden;
  height: 0;
  overflow: hidden;
}

${SELECTOR.unsupported} {
  display: block;
  margin: 4px 0;
  padding: 4px 8px;
  border: 1px dashed #999;
  color: #555;
  font: italic 12px/1.4 sans-serif;
}
    `;

    const print = `
@media print {

  ${SELECTOR.printPageBreak} {
    break-after: page;
  }

}
    `;

    return { screen, print }
  }

  _testScreenOnlyStyle() {
    return `
/* DEBUG PREVIEW */
@media screen {

  ${SELECTOR.contentFlow} {
    background:repeating-linear-gradient(
      -45deg,
      rgba(222, 222, 222, .1),
      rgba(222, 222, 222, .1) 10px,
      rgba(222, 222, 222, .2) 10px,
      rgba(222, 222, 222, .2) 20px
    );
  }

  ${SELECTOR.overlayFlow} {
    background:repeating-linear-gradient(
      45deg,
      rgba(222, 222, 222, 0),
      rgba(222, 222, 222, 0) 18px,
      rgba(0, 166, 255, 0.05) 18px,
      rgba(0, 166, 255, 0.05) 20px
    );
  }

  ${SELECTOR.virtualPaperGap} {
    background: #ff000020;
  }

  ${SELECTOR.pageFooter},
  ${SELECTOR.pageHeader} {
    background: #fff1ff99;
  }
  ${SELECTOR.pageBodySpacer} {
    background: #ffee0020;
  }
  ${SELECTOR.runningSafety} {
    background: #f200ff;
    outline: 0.1px dashed #f200ff88;
  }
  ${SELECTOR.frontpageElement} {
    background: #00fcff20;
  }

  ${SELECTOR.neutral} {
    background: #00ffee10;
  }

  ${SELECTOR.textNode} {
    background: #00ff0010;
  }

  ${SELECTOR.textGroup},
  ${SELECTOR.textLine} {
    background: #0000ff08;
  }
}
    `;
  }
}
