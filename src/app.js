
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
import { describeFont, watchFontsLoadedFromNow } from './preprocess/fonts.js';
import { LAYOUT_ISSUE } from './journal/layoutIssues.js';
import { DECISION, REASON } from './journal/decisions.js';
import { reloadOnce, takeReloadMark } from './lateFontReload.js';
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

    // * Whether this run follows a reload the library made for a font that
    // * came too late. The mark is taken away at once, on every run (see
    // * lateFontReload.js).
    this._isRunAfterReloadForLateFont = takeReloadMark();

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
    this._isRunAfterReloadForLateFont && this.context.journal.record({
      owner: document.documentElement,
      ownerKind: 'document',
      decision: DECISION.runAfterReloadForLateFont,
      detail: 'This run follows a reload made because a font came too late and moved the pages. The page is not reloaded again.',
    });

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
    const fontsDuringLayout = watchFontsLoadedFromNow(document.fonts);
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
    const preview = new Preview({
      config: this.config,
      DOM: DOM,
      selector: this.selector,
      node: node,
      layout: layout,
      paper: paper,
      pages: pages,
      mutationQueue,
    });
    const previewValidations = await preview.create();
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
    // * Returns the numbers of the pages that are not where they were
    // * computed; none when every page fits.
    const validate = (validations) => {
      const validator = new Validator({
        config: this.config,
        DOM: DOM,
        selector: this.selector,
        node: node,
        layout: layout,
        pages: pages,
        previewValidations: validations,
      });
      validator.init();
      return validator.getPagesWithProblems();
    };
    const pagesWithProblems = validate(previewValidations);
    this.debugMode && console.timeEnd("⏱️ Validator time");
    stageTimes.end('validator');
    // * The measuring is over: the scroll of the page is given back.
    this._scrollLock.release();

    // * Send the layout issues (see journal/layoutIssues.js) now that the
    // * pages are known, before the root gets the success attribute: a user
    // * who waits for it has all the issues by then.
    // * A font that came during the layout spoils the pages only when it
    // * moved them: the validator has seen whether every page break is
    // * still on its sheet. If the pages fit, the font did no harm. If not,
    // * the pages are wrong, and the document is not shown (see
    // * preprocess/fonts.js and docs/developer/RESOURCES.md).
    // * The user gets the fact and what to do; the journal gets the details:
    // * which fonts, which pages, and what the library did.
    const lateFonts = fontsDuringLayout.stop();
    const spoiledByLateFont = lateFonts.length > 0 && pagesWithProblems.length > 0;
    const recordLateFonts = (decision, faces, pagesOutOfPlace, detail) => this.context.journal.record({
      owner: document.documentElement,
      ownerKind: 'document',
      decision,
      reason: pagesOutOfPlace.length ? REASON.lateFontMovedPages : null,
      detail,
      level: pagesOutOfPlace.length ? 'error' : 'decision',
      values: { fonts: faces.map(describeFont), pagesOutOfPlace },
    });
    if (lateFonts.length && !spoiledByLateFont) {
      recordLateFonts(DECISION.lateFontDidNoHarm, lateFonts, [],
        'Fonts finished loading during the layout, and every page was still where it was computed.');
    }
    // * With the option on, the page is reloaded once (see
    // * lateFontReload.js); the journal records why, then the page goes.
    const reloadForLateFont = (faces, pagesOutOfPlace) => {
      if (!isTruthy(this.config.reloadOnLateFont) || this._isRunAfterReloadForLateFont) return false;
      recordLateFonts(DECISION.pageReloadedForLateFont, faces, pagesOutOfPlace,
        'A font came too late and moved the pages: the page is reloaded once.');
      this.statusPanel.showStage('Reloading the page: a font loaded too late');
      console.info('[HTML2PDF4DOC] Reloading the page once: a font loaded too late and moved the pages.');
      return reloadOnce();
    };
    const spoilingMessage = (faces) => describeSpoilingFonts(faces, this._isRunAfterReloadForLateFont);

    if (spoiledByLateFont && reloadForLateFont(lateFonts, pagesWithProblems)) {
      return;
    }
    if (spoiledByLateFont) {
      this.context.layoutIssues.report({
        kind: LAYOUT_ISSUE.fontLoadedDuringLayout,
        message: spoilingMessage(lateFonts),
      });
      recordLateFonts(DECISION.documentNotShown, lateFonts, pagesWithProblems,
        'Fonts finished loading during the layout, and the validator found pages out of their places before the document was shown.');
    }

    const findPage = createPageFinder(node, layout.root);
    this.context.layoutIssues.send(findPage);
    // * A resource issue gets the page of its element too: there the user
    // * looks at what was laid out without the resource.
    resourceIssues.forEach(issue => { issue.page = issue.element ? findPage(issue.element) : null; });

    this.context.journal.complete();

    if (spoiledByLateFont) {
      preloader.remove();
      const layoutIssues = this.context.layoutIssues.list();
      this.statusPanel.showFailure(spoilingMessage(lateFonts));
      // * The console gets it too, for when the panel is closed or turned
      // * off, and for a program that reads the console.
      console.warn(`[HTML2PDF4DOC] ${spoilingMessage(lateFonts)}`);
      printIssueGroups(groupIssues({ layoutIssues, resourceIssues }), layoutIssues.length + resourceIssues.length);
      console.timeEnd("[HTML2PDF4DOC] Total time");
      return;
    }

    preview.makeRootVisible();

    // * A font may still come after the document is shown, for example one
    // * whose loading hung past the limit. Then the validator checks the
    // * pages again, and if the font has moved them, the document is hidden.
    watchFontsLoadedFromNow(document.fonts, (faces) => {
      const pagesOutOfPlace = validate({});
      if (!pagesOutOfPlace.length) {
        recordLateFonts(DECISION.lateFontDidNoHarm, faces, [],
          'Fonts finished loading after the document was shown, and every page was still where it was computed.');
        return;
      }
      DOM.setStyles(layout.root, { visibility: 'hidden' });
      if (reloadForLateFont(faces, pagesOutOfPlace)) return;
      this.context.layoutIssues.reportAfterSend({
        kind: LAYOUT_ISSUE.fontLoadedDuringLayout,
        message: spoilingMessage(faces),
      });
      recordLateFonts(DECISION.documentHidden, faces, pagesOutOfPlace,
        'Fonts finished loading after the document was shown, and the validator found pages out of their places, so the document was hidden.');
      this.statusPanel.showFailure(spoilingMessage(faces));
      console.warn(`[HTML2PDF4DOC] ${spoilingMessage(faces)}`);
    });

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

// * The message for fonts that came too late and moved the pages. It is for
// * any reader of the document, so it says what happened and what to do,
// * in plain words.
// * After the page was reloaded once for a late font, reloading again is
// * not likely to help: the message says to check that the font can be
// * reached.
function describeSpoilingFonts(faces, afterReload = false) {
  const names = [...new Set(faces.map(describeFont))];
  const fonts = names.length > 1 ? `the fonts ${names.join(', ')}` : `the font ${names[0]}`;
  if (afterReload) {
    const check = names.length > 1 ? 'the fonts can' : 'the font can';
    return `The pages came out wrong because ${fonts} loaded too late, even after the page was reloaded. Check that ${check} be reached, then reload the page.`;
  }
  return `The pages came out wrong because ${fonts} loaded too late. Reload the page to lay out the document again.`;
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
