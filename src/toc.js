export default class Toc {

  constructor({
    config,
    DOM,
    selector,
    node,
    layout,
  }) {

    // * From config:
    this._globalDebugMode = config.debugMode;
    this._debug = config.debugMode ? { ...config.debugConfig.toc } : {};
    this._assert = config.consoleAssert ? true : false;

    this._DOM = DOM;
    this._node = node;
    this._tocPageNumberSelector = config.tocPageNumberSelector;
    this._root = layout.root;
    this._contentFlow = layout.contentFlow;
    this._pageDividerSelector = selector.pageDivider;
  }

  render() {
    this._globalDebugMode && console.time("Processing TOC");

    this._debug._ && console.log(`
📑 TOC: I am here!

tocPageNumberSelector:
 • ${this._tocPageNumberSelector}
 pageDividerSelector:
 • ${this._pageDividerSelector}
      `);

    const tocPageNumberBoxes = this._DOM.getAll(this._tocPageNumberSelector, this._contentFlow);
    this._debug._ && console.log('📑 tocPageNumberBoxes', tocPageNumberBoxes.length);

    if (!tocPageNumberBoxes.length) {
      this._debug._ && console.log('📑 no valid toc');
      return
    }

    // 1) collect the 'Page markers' with their 'pageTop' positions
    // 2) collect the 'Boxes for numbers' with the 'targetTop' positions
    //    of their targets
    // 3) walk both in the order of their positions: each target gets the
    //    number of the last page that starts above it.
    // * The positions are sorted as numbers, in one array. A plain object
    // * keyed by the positions would list its integer keys first and the
    // * others, such as "-1" or "120.5", after them in the order they were
    // * added, and two targets at the same position would share one key.

    // Use registry as the source of truth; DOM [page] is for visibility/tests only.
    const pageDividerRegistry = this._node.getRegisteredPageDividers?.();
    const pageDividerEntries = pageDividerRegistry && pageDividerRegistry.size
      ? [...pageDividerRegistry.entries()]
      : this._DOM.getAll(this._pageDividerSelector, this._contentFlow).map((marker, index) => ([index + 1, marker]));

    // * The conditions for the following code snippet are as follows:
    // - It should be executed after the preview is rendered.
    // * A target at the very top of a page belongs to that page: when a page
    // * marker and a target have the same position, the marker comes first.
    const dataFromPagesMarkers = pageDividerEntries.map(([pageNum, marker]) => ({
      top: this._node.getTop(marker, this._root),
      page: String(pageNum),
    }));
    this._debug._ && console.log('📑 dataFromPagesMarkers', dataFromPagesMarkers);

    const dataFromTOC = tocPageNumberBoxes.reduce((acc, box) => {
      const id = this._DOM.getDataId(box);
      const target = this._DOM.getElementById(id);
      if (!target) {
        this._debug._ && console.warn('📑 no target for the TOC entry', id, box);
        return acc;
      }
      acc.push({
        box: box,
        id: id,
        top: this._node.getTop(target, this._root),
      });
      return acc;
    }, []);
    this._debug._ && console.log('📑 dataFromTOC', dataFromTOC);

    const tocObject = [...dataFromPagesMarkers, ...dataFromTOC]
      .sort((a, b) => (a.top - b.top) || ((a.page ? 0 : 1) - (b.page ? 0 : 1)));

    let pageAcc = 0;

    this._debug._ && console.groupCollapsed('Processing obj');
    for (const entry of tocObject) {
      this._debug._ && console.log(`Processing ${entry.top}:`, entry);

      if (entry.page) {
        pageAcc = entry.page;
      } else {
        entry.page = pageAcc;
        this._DOM.setInnerHTML(entry.box, pageAcc)
      }
    }
    this._debug._ && console.groupEnd('Processing obj');

    this._debug._ && console.log('📑 tocObject', tocObject);

    this._globalDebugMode && console.timeEnd("Processing TOC");
  }
}
