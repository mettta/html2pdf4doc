import * as Logging from '../utils/logging.js';
import * as Selectors from './modules/selectors.js';
import * as SelectorHeuristics from './modules/selectorHeuristics.js';
import * as Stylers from './modules/stylers.js';
import * as Positioning from './modules/positioning.js';
import * as Getters from './modules/getters.js';
import * as Creators from './modules/creators.js';
import * as Splitters from './modules/splitters.js';
import * as Markers from './markers/index.js';
import * as MarkersApi from './markers/api.js';
import * as Wrappers from './modules/wrappers.js';
import * as Fitters from './modules/fitters.js';
import * as PageBreaks from './modules/pagebreaks.js';
import * as Children from './modules/children.js';
import * as Media from './modules/media.js';
import * as Unsupported from './modules/unsupported.js';
import * as Normalizer from './modules/normalizer.js';
import * as Slicers from './modules/slicers.js';
import * as FlowFilters from './modules/flowfilters.js';
import * as Cache from './modules/cache.js';
import * as PaginationRows from './modules/pagination/rows.js';
import * as PaginationFitters from './modules/pagination/fitters.js';
import * as PaginationState from './modules/pagination/state.js';
import * as PaginationKernel from './modules/pagination/kernel.js';
import * as PaginationMetrics from './modules/pagination/metrics.js';
import * as PaginationOverflow from './modules/pagination/overflow.js';
import * as PaginationShortTail from './modules/pagination/shortTail.js';
import * as PaginationEvaluation from './modules/pagination/evaluation.js';
import * as PaginationResolution from './modules/pagination/resolution.js';
import CacheState from './cache/index.js';
import { MarkersState } from './markers/index.js';
import Paragraph from './elements/paragraph.js';
import Table from './elements/table.js';
import TableLike from './elements/tableLike.js';
import Grid from './elements/grid.js';
import Pre from './elements/pre.js';


export default class Node {
  constructor({
    config,
    DOM,
    selector
  }) {
    this._config = config;
    this._DOM = DOM;
    this._selector = selector;
    // * From config:
    this._debug = config.debugMode ? { ...config.debugConfig.node } : {};
    this._assert = config.consoleAssert ? true : false;
    this._markupDebugMode = this._config.markupDebugMode;
    this._markers = new MarkersState({
      debugMode: this._config.debugMode,
      markupDebugMode: this._config.markupDebugMode,
      setAttribute: this._DOM.setAttribute.bind(this._DOM),
      removeAttribute: this._DOM.removeAttribute.bind(this._DOM),
    });
    this._marks = this._markers.marks;
    this._cache = new CacheState();
    // * Set when an element gets the noScale mark (see isNoScaleBlock).
    this._hasNoScaleElements = false;
    // * A block that must keep its size (see isNoScaleBlock) may still be
    // * reduced by this many pixels to stay in the space left on a page,
    // * so that a tiny difference does not move it on and leave a gap.
    this._noScaleTolerance = 4;
    // * How a block that cannot be split is reduced to stay in the space left
    // * on a page, for each kind of block (see getBlockReductionKind,
    // * canReduceBlockIntoSpace and docs/MEDIA_POLICY.md):
    // * - minRatio: reduce the block if it keeps more than this share of the
    // *   height it would have on a new page. This keeps a small block from
    // *   moving on and leaving a gap for the sake of a small reduction;
    // * - halfPage: also reduce it when the space is at least half of a page,
    // *   so that a large block does not leave half of a page empty;
    // * - readableScale (tables): the smallest scale at which the text of the
    // *   table stays readable. A nested table that needs more reduction to fit
    // *   on a page is not supported (see unsupported.js).
    // * The kinds:
    // * - media: an image, or a block treated like one (isMediaLikeBlock);
    // * - unsplitTable: a table that the layout does not cut into rows, but
    // *   moves or reduces whole, like an image. An ordinary table is cut into
    // *   rows and never gets these parameters. A table is kept whole when it
    // *   is a short table inside a table cell (see unsupported.js), or when
    // *   it is marked as not to be split (data-no-break-selectors) and stands
    // *   in a table or grid cell, or in the main flow of the page. Its text
    // *   must stay readable, so it has its own parameters. A part of a table
    // *   cut by the layout is not such a table.
    // * - text: a block of text kept in one piece (see isWholeTextBlock).
    // * Text, and a table kept whole, must stay readable, so they are never
    // * reduced into the space left (minRatio 1: the block would have to keep
    // * more than all of its height). They move on, and only when they are
    // * taller than the page they move to are they reduced to fit it.
    this._blockReductionParams = {
      media: { minRatio: 0.8, halfPage: true },
      unsplitTable: { minRatio: 1, halfPage: false, readableScale: 0.8 },
      text: { minRatio: 1, halfPage: false },
    };

    Object.assign(this, Logging);

    Object.assign(this, Selectors);
    Object.assign(this, SelectorHeuristics);
    Object.assign(this, Stylers);
    Object.assign(this, Positioning);
    Object.assign(this, Getters);
    Object.assign(this, Creators);
    Object.assign(this, Splitters);
    Object.assign(this, MarkersApi);
    Object.assign(this, Markers);
    Object.assign(this, Wrappers);
    Object.assign(this, Fitters);
    Object.assign(this, PageBreaks);
    Object.assign(this, Children);
    Object.assign(this, Media);
    Object.assign(this, Unsupported);
    Object.assign(this, Normalizer);
    Object.assign(this, Slicers);
    Object.assign(this, FlowFilters);
    Object.assign(this, Cache);
    Object.assign(this, PaginationRows);
    Object.assign(this, PaginationFitters);
    Object.assign(this, PaginationState);
    Object.assign(this, PaginationKernel);
    Object.assign(this, PaginationMetrics);
    Object.assign(this, PaginationOverflow);
    Object.assign(this, PaginationShortTail);
    Object.assign(this, PaginationEvaluation);
    Object.assign(this, PaginationResolution);

    this._paragraph = new Paragraph({
      config: this._config,
      DOM: this._DOM,
      selector: this._selector,
      node: this,
    });
    this._pre = new Pre({
      config: this._config,
      DOM: this._DOM,
      selector: this._selector,
      node: this,
    });
    this._table = new Table({
      config: this._config,
      DOM: this._DOM,
      selector: this._selector,
      node: this,
    });
    this._grid = new Grid({
      config: this._config,
      DOM: this._DOM,
      selector: this._selector,
      node: this,
    });
    this._tableLike = new TableLike({
      config: this._config,
      DOM: this._DOM,
      selector: this._selector,
      node: this,
    });
  }

  clearTemplates(root) {
    // Remove all <template>s, if there are any in the Root.
    const templates = this._DOM.getAll('template', root);
    templates.forEach((el) => this._DOM.removeNode(el));
  }

  // **********

  notSolved(element) {
    // TODO !!!
    // помещать такой объект просто на отдельную страницу
    // проверить, если объект больше - как печатаются номера и разрывы
    const tag = this._DOM.getElementTagName(element);
    // return (tag === 'OBJECT')
    return false
  }

}
