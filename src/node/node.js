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
import * as WideContent from './modules/wideContent.js';
import * as Normalizer from './modules/normalizer.js';
import * as Slicers from './modules/slicers.js';
import * as FlowFilters from './modules/flowfilters.js';
import * as Cache from './modules/cache.js';
import * as PaginationRows from './modules/pagination/rows.js';
import * as PaginationFitters from './modules/pagination/fitters.js';
import * as PaginationState from './modules/pagination/state.js';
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
    selector,
    context = null,
  }) {
    this._config = config;
    // * The context of the run (see runContext.js): the journal of decisions
    // * and the other objects the parts of the layout share.
    this._context = context;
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
    // * A block may be reduced in any case where it moves to: in a table or
    // * grid row, a block that must keep its size (see isNoScaleBlock) but
    // * is taller than the room it would get on a new part (see
    // * canReduceBlockIntoSpace), or the last row of a table that does not
    // * fit there together with the TFOOT (see _keepTfootWithLastRow in
    // * table.js). Then it keeps its size in neither place, and moving it on
    // * would leave the current page almost empty for a block that is only
    // * a little larger on the next one. It is reduced here when the room
    // * here is at least this share of the room it would get there.
    // * This is not minRatio below, the share of its own height that a block
    // * keeps when it is reduced into the space left: this one compares the
    // * rooms of two places for a block that is reduced in both. The two are
    // * set apart, so each can be changed by itself.
    this._reduceAnywayHereMinRoomShare = 0.75;
    // * The share of the room of a part that a row gets when its set height
    // * is more than that room (see _fitSetHeightsToParts in rowSplitter.js).
    // * A whole part would leave such a row alone on its page; half of it
    // * keeps the row tall, as its author made it, and leaves room for the
    // * rows around it. Content that is taller holds the row by itself.
    this._setHeightPartShare = 0.5;
    // * How an atomic element (a block that is placed whole, see
    // * getAtomicType) is reduced to stay in the space left on a page,
    // * for each type (see canReduceBlockIntoSpace and docs/MEDIA_POLICY.md):
    // * - minRatio: reduce the block if it keeps more than this share of the
    // *   height it would have on a new page. This keeps a small block from
    // *   moving on and leaving a gap for the sake of a small reduction;
    // * - halfPage: also reduce it when the space is at least half of a page,
    // *   so that a large block does not leave half of a page empty.
    // * An image (media), an empty box with a set height (box) and a block
    // * that the user does not allow to split (protected) have the same
    // * rules, but they are separate types, so that they can differ later.
    // * An element that the layout has no way to split yet (unimplemented),
    // * such as a formula or a short table kept whole in a table cell, holds
    // * text that must stay readable. It is never reduced into the space left
    // * (minRatio 1: it would have to keep more than all of its height):
    // * it moves on, and only when it is taller than the page it moves to
    // * is it reduced to fit it. A block with a set height and content (sized)
    // * may hold text too, and it has the same rules.
    this._blockReductionParams = {
      media: { minRatio: 0.8, halfPage: true },
      box: { minRatio: 0.8, halfPage: true },
      protected: { minRatio: 0.8, halfPage: true },
      unimplemented: { minRatio: 1, halfPage: false },
      sized: { minRatio: 1, halfPage: false },
    };
    // * The smallest scale at which the text of a table stays readable.
    // * A table inside a table cell that needs more reduction to fit on a page
    // * is not supported (see unsupported.js).
    this._readableTableScale = 0.8;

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
    Object.assign(this, WideContent);
    Object.assign(this, Normalizer);
    Object.assign(this, Slicers);
    Object.assign(this, FlowFilters);
    Object.assign(this, Cache);
    Object.assign(this, PaginationRows);
    Object.assign(this, PaginationFitters);
    Object.assign(this, PaginationState);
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
