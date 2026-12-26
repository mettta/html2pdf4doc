
import SELECTOR, { withLegacySelector } from './selector.js';
import DocumentObjectModel from './DOM.js';
import Layout from './layout.js';
import Node from './node/index.js';
import Pages from './pages/index.js';
import Paper from './paper.js';
import Preview from './preview.js';
import Toc from './toc.js';
import Validator from './validator.js';
import StatusPanel from './statusPanel.js';
import { groupIssues, printIssueGroups } from './journal/issueGroups.js';
import ScrollLock from './scrollLock.js';
import Preloader from './preloader.js';
import Preprocess from './preprocess/index.js';
import { describeFont, watchFontsDuringLayout } from './preprocess/fonts.js';
import { LAYOUT_ISSUE } from './journal/layoutIssues.js';
import isTruthy from './utils/isTruthy.js';
import buildAppConfig from './appConfig.js';
import { normalizeLegacyConfigParams } from './config.js';
import { forceLayoutParticipation } from './utils/forceLayoutParticipation.js';
import { createMutationQueue } from './mutations/queue.js';
import { waitForProgrammaticRenderReady } from './renderReady.js';
import RunContext from './runContext.js';
import StageTimes from './journal/stageTimes.js';

const CONSOLE_CSS_LABEL = `color:Gray;border:1px solid;`

export default class App {
  /**
   * @param {Object} params - the options of the run
   * @param {Object} [hooks]
   * @param {function(RunContext):void} [hooks.onRunContext] - called when the
   *   context of the run is created, so that the caller can reach its journal
   *   (see index.js)
   */
  constructor(params, { onRunContext } = {}) {
    this.params = normalizeLegacyConfigParams(params);
    this.onRunContext = onRunContext;
    // * The context of the run (see runContext.js), created in render.
    this.context = null;
    this.forcedDebugMode = isTruthy(params.forcedDebugMode);
    this.debugMode = isTruthy(params.debugMode) || this.forcedDebugMode;
    this.preloader = params.preloader;
    this.selector = SELECTOR;
    this.config;
  }

  async render() {
    // * The status panel (see statusPanel.js) shows a failure too: an error
    // * in the work is shown there, and then thrown on as before.
    try {
      return await this._render();
    } catch (error) {
      this.statusPanel?.showFailure(`The layout failed: ${error?.message || error}`);
      throw error;
    } finally {
      // * The scroll of the page is given back however the work ended (see
      // * scrollLock.js).
      this._scrollLock?.release();
    }
  }

  async _render() {
    console.time("[HTML2PDF4DOC] Total time");
    const startTime = performance.now();
    // * The time of each stage (see journal/stageTimes.js). It is created
    // * here, before the context of the run: the first stages wait for the
    // * page before the context exists.
    const stageTimes = new StageTimes();

    // LEGACY(lazy-early): called here, before the HTML was read to its end, so
    // a script that starts in the head of the page found no images.
    // forceLayoutParticipation();

    this.debugMode && console.log('🏁 document.readyState:', document.readyState)

    document.addEventListener("readystatechange", (event) => {
      this.debugMode && console.log('🏁 readystatechange:', document.readyState)
    });

    // * ⏰ window.addEventListener("DOMContentLoaded")

    stageTimes.start('waitForDocument');
    this.debugMode && console.time("⏱️ await DOMContentLoaded time");
    if (document.readyState === "loading") {
      await new Promise(resolve => {
        window.addEventListener("DOMContentLoaded", (event) => {
          this.debugMode && console.log("⏰ EVENT: DOMContentLoaded");
          resolve();
        });
      });
    } else {
      this.debugMode && console.log("🕰️ EVENT: DOMContentLoaded (event fired before init)");
    }
    this.debugMode && console.timeEnd("⏱️ await DOMContentLoaded time");
    stageTimes.end('waitForDocument');

    // * Lazy images load at once, and a page without the library's styles
    // * does not skip the layout of hidden parts (see
    // * forceLayoutParticipation). This needs the whole HTML read: a script
    // * that starts in the head of the page would find no images before.
    // * The browser does not hold the load event of the window for an image
    // * switched here, so the library waits for it with the other resources
    // * (see preprocess.js).
    forceLayoutParticipation();

    this.debugMode && console.time("⏱️ create Preloader time");
    const preloader = new Preloader(this.params);
    if (this.preloader === 'true') {
      preloader.create();
    }
    this.debugMode && console.timeEnd("⏱️ create Preloader time");

    // * process config
    this.debugMode && console.time("⏱️ Config time");
    this.debugMode && console.groupCollapsed('%c config ', CONSOLE_CSS_LABEL + 'color:LightGray');
    // ** Merging the user configuration (config) with the debugging settings (debugConfig).
    // ** This allows centralized management of logging and other debugging options,
    // ** passing them through the config object to all required classes.
    this.config = buildAppConfig(this.params);
    this.debugMode && console.groupEnd();
    this.debugMode && console.info('⚙️ Current config with debugConfig:', this.config);
    this.debugMode && console.timeEnd("⏱️ Config time");

    this.statusPanel = new StatusPanel({ config: this.config, document });
    this.statusPanel.create();

    // * A page that is laid out already: the browser saved it after the
    // * layout ("Save page as", the whole page or MHTML). Such a copy holds
    // * the result of the layout, its styles, and the script of the library
    // * too. Laid out again, the result is broken: the layout takes its own
    // * pages as the content. So the copy is shown as it is, and it can be
    // * printed as it is. The root of an older version has the legacy name.
    // * The console gets the page count and the total time as after a
    // * layout, because tools such as html2pdf4doc_python wait for them.
    const laidOutRoot = document.querySelector(withLegacySelector(`${this.selector.root}[success]`));
    if (laidOutRoot) {
      const pageCount = Number(laidOutRoot.getAttribute('pages')) || null;
      this.statusPanel.showAlreadyLaidOut(pageCount);
      preloader.remove();
      console.info('[HTML2PDF4DOC] The page is laid out already, for example a copy saved after the layout. It is shown as it is.');
      console.info(`[HTML2PDF4DOC] Page count:`, pageCount);
      console.timeEnd("[HTML2PDF4DOC] Total time");
      return;
    }

    this.statusPanel.showStage('Waiting for the page to load');

    // * `this.config.debugConfig.testSignals.forcedModeLog` is FALSE by default,
    // * and enables by forced debug mode.
    this.config.debugConfig.testSignals.forcedModeLog && console.info('[HTML2PDF4DOC] 🛠️ Forced debug mode is active.');
    // * `consoleAssert` enables in user config OR by forced debug mode.
    this.config.consoleAssert && console.info('[HTML2PDF4DOC] 🧧 Assertions enabled.');

    // * prepare helpers

    this.debugMode && console.time("⏱️ DOM helpers init time");
    const DOM = new DocumentObjectModel({
      DOM: window.document,
      config: this.config,
    });
    this.debugMode && console.timeEnd("⏱️ DOM helpers init time");

    this.context = new RunContext({
      config: this.config,
      DOM,
      selector: this.selector,
      stageTimes,
    });
    this.onRunContext?.(this.context);

    this.debugMode && console.time("⏱️ node helpers init time");
    const node = new Node({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      context: this.context,
    });
    this.context.node = node;
    this.context.markers = node._markers;
    this.debugMode && console.timeEnd("⏱️ node helpers init time");

    // * ⏰ window.addEventListener("load")

    stageTimes.start('waitForLoad');
    this.debugMode && console.time("⏱️ await window load time");
    if (document.readyState !== "complete") {
      await new Promise(resolve => {
        window.addEventListener("load", (event) => {
          this.debugMode && console.log("⏰ EVENT: window load");
          resolve();
        });
      });
    } else {
      this.debugMode && console.log("🕰️ EVENT: window load (event fired before init)");
    }
    this.debugMode && console.timeEnd("⏱️ await window load time");
    stageTimes.end('waitForLoad');

    // Wait for page-side async renderers before measuring final DOM dimensions.
    stageTimes.start('renderReady');
    this.debugMode && console.time("⏱️ await renderReady time");
    await waitForProgrammaticRenderReady({
      config: this.config,
      debugMode: this.debugMode,
      renderReady: this.config.renderReady,
    });
    this.debugMode && console.timeEnd("⏱️ await renderReady time");
    stageTimes.end('renderReady');

    // * The page is measured from here to the end of the validator: its
    // * scroll is held at the top meanwhile, and given back at the end (see
    // * scrollLock.js and render).
    this._scrollLock = new ScrollLock(window).lock();
    this.context.progress.afterPause = () => this._scrollLock.hold();

    // * prepare layout (DOM manipulation)

    stageTimes.start('layout');
    this.debugMode && console.time("⏱️ Layout time");
    this.debugMode && console.groupCollapsed('%c Layout ', CONSOLE_CSS_LABEL);
    const layout = new Layout({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
    });
    // * The layout moves the content of the page, and an OBJECT or an EMBED
    // * loads its content again after the move. Its events are listened for
    // * from here, so that none is missed (see preprocess/objectsAndEmbeds.js).
    const preprocess = new Preprocess(this.config, DOM);
    preprocess.watch();
    layout.create();
    this.context.layout = layout;
    this.debugMode && console.groupEnd();
    this.debugMode && console.timeEnd("⏱️ Layout time");
    stageTimes.end('layout');
    if (!layout.success) {
      this.debugMode && console.error('Failed to create layout.\n\nWe have to interrupt the process of creating PDF preview.');
      this.statusPanel.showFailure('The layout could not start: its elements could not be added to the page. See the console for details.');
      return
    } else {
      // this.debugMode && console.log('🚩 layout.success:', layout.success);
    }

    // * ensure fonts and external resources are ready for stable layout
    stageTimes.start('preprocess');
    this.debugMode && console.time("⏱️ Preprocess time");
    this.debugMode && console.groupCollapsed('%c Preprocess ', CONSOLE_CSS_LABEL);
    this.statusPanel.showStage('Loading the resources of the page');
    const resourceIssues = await preprocess.run();
    // * A font that finishes loading from here to the end of the validator
    // * changes the text after it was measured (see preprocess/fonts.js).
    const fontsDuringLayout = watchFontsDuringLayout(document.fonts);
    // * The page may have been scrolled while the resources were awaited.
    this._scrollLock.hold();
    this.debugMode && console.groupEnd();
    this.debugMode && console.timeEnd("⏱️ Preprocess time");
    stageTimes.end('preprocess');

    // * The preparation of the layout: the paper is measured, and the
    // * content is marked for the layout before the first page is found
    // * (see Pages.calculate). It has no steps of progress, so the panel only
    // * names it. It runs in one piece without pauses, so a pause is made
    // * here, for the browser to draw the new text.
    this.statusPanel.showStage('Preparing the layout');
    await this.context.progress.pauseNow();

    // * calculate and prepare 'paper'
    this.debugMode && console.info('%c calculate Paper params ', CONSOLE_CSS_LABEL);
    stageTimes.start('paper');
    this.debugMode && console.time("⏱️ Paper time");
    const paper = new Paper({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
    });
    this.debugMode && console.timeEnd("⏱️ Paper time");
    stageTimes.end('paper');
    this.context.paper = paper;
    if (!paper || !paper.bodyHeight || !paper.bodyWidth) {
      this.debugMode && console.error('Failed to create paper calculations.\n\nWe have to interrupt the process of creating PDF preview.');
      this.statusPanel.showFailure('The layout could not start: the size of the paper could not be measured.');
      return
    } else {
      // this.debugMode && console.log('🚩 paper.bodyHeight:', paper.bodyHeight);
    }

    // * calculate pages (DOM manipulation)

    stageTimes.start('pages');
    this.debugMode && console.time("⏱️ Pages time");
    this.debugMode && console.group('%c Pages ', CONSOLE_CSS_LABEL); // Collapsed
    // Defer selected DOM writes from pagination and apply them in Preview stage.
    const mutationQueue = createMutationQueue();
    const pages = await new Pages({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
      referenceHeight: paper.bodyHeight,
      referenceWidth: paper.bodyWidth,
      mutationQueue,
    }).calculate();
    this.context.pages = pages;
    this.context.progress.layoutEnded({ pageCount: pages.length });
    this.debugMode && console.groupEnd();
    this.debugMode && console.timeEnd("⏱️ Pages time");
    stageTimes.end('pages');

    // * render preview (DOM manipulation)

    stageTimes.start('preview');
    this.debugMode && console.time("⏱️ Preview time");
    this.debugMode && console.groupCollapsed('%c Preview ', CONSOLE_CSS_LABEL);
    const previewValidations = await new Preview({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
      paper: paper,
      pages: pages,
      mutationQueue,
    }).create();
    this.context.progress.previewEnded();
    this.debugMode && console.groupEnd();
    this.debugMode && console.timeEnd("⏱️ Preview time");
    stageTimes.end('preview');

    // * render TOC page numbers

    stageTimes.start('toc');
    this.debugMode && console.time("⏱️ Toc time");
    new Toc({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
    }).render();
    this.debugMode && console.timeEnd("⏱️ Toc time");
    stageTimes.end('toc');

    // * perform validations

    stageTimes.start('validator');
    this.debugMode && console.time("⏱️ Validator time");
    // * Force a layout pass before validation by scrolling and waiting 2 frames
    // * so deferred rendering effects show up in measurements (if not neutralized).
    // *** Adds ~5-25 milliseconds to total processing time.
    // * The page is moved through the lock, which holds it where it is
    // * moved (see scrollLock.js).
    // LEGACY(scroll-lock): window.scrollTo(0, document.body.scrollHeight); ... window.scrollTo(0, 0);
    this._scrollLock.scrollTo(0, document.body.scrollHeight);
    await new Promise(resolve => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this._scrollLock.scrollTo(0, 0);
          resolve();
        });
      });
    });
    new Validator({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
      pages: pages,
      previewValidations,
    }).init();
    this.debugMode && console.timeEnd("⏱️ Validator time");
    stageTimes.end('validator');
    // * The measuring is over: the scroll of the page is given back.
    this._scrollLock.release();

    // * Send the layout issues (see journal/layoutIssues.js) now that the
    // * pages are known, before the root gets the success attribute: a user
    // * who waits for it has all the issues by then.
    fontsDuringLayout.stop().forEach(face => this.context.layoutIssues.report({
      kind: LAYOUT_ISSUE.fontLoadedDuringLayout,
      message: `The pages may be laid out wrong: the font ${describeFont(face)} loaded too late. Reload the page to fix this.`,
    }));

    const findPage = createPageFinder(node, layout.root);
    this.context.layoutIssues.send(findPage);
    // * A resource issue gets the page of its element too: there the user
    // * looks at what was laid out without the resource.
    resourceIssues.forEach(issue => { issue.page = issue.element ? findPage(issue.element) : null; });

    this.context.journal.complete();

    // * set the attribute that means that rendering is completed successfully
    DOM.setAttribute(layout.root, '[success]');
    DOM.setAttribute(layout.root, '[pages]', pages.length);

    // ? CONDITION
    // ! preloader.remove();

    preloader.remove();

    const layoutIssues = this.context.layoutIssues.list();
    this.statusPanel.showResult({
      pageCount: pages.length,
      seconds: (performance.now() - startTime) / 1000,
      layoutIssues,
      resourceIssues,
    });
    // * The same issues in the console, in every mode, for when the status
    // * panel is closed or turned off (see journal/issueGroups.js).
    printIssueGroups(groupIssues({ layoutIssues, resourceIssues }), layoutIssues.length + resourceIssues.length);

    console.info(`[HTML2PDF4DOC] Page count:`, pages.length);
    this.debugMode && console.info(`[HTML2PDF4DOC] Stage times: ${stageTimes}`);
    console.timeEnd("[HTML2PDF4DOC] Total time");
  }
}

// * Returns a function that finds the number of the page an element is on,
// * after the preview: the number of the last page whose divider is not
// * below the top of the element, as for the numbers of the TOC (see toc.js).
// * Returns null for an element that is no longer in the document.
function createPageFinder(node, root) {
  const pageTops = [...node.getRegisteredPageDividers().entries()]
    .map(([page, divider]) => ({ page, top: node.getTop(divider, root) }))
    .sort((a, b) => a.top - b.top);
  return (element) => {
    if (!element.isConnected) return null;
    const elementTop = node.getTop(element, root);
    let page = null;
    for (const pageTop of pageTops) {
      if (pageTop.top > elementTop) break;
      page = pageTop.page;
    }
    return page;
  };
}
