import { VERSION } from './version.js';
console.info(`[HTML2PDF4DOC] Version:`, VERSION);

import App from './app.js';

const script = document.currentScript;
const dataset = script && script.dataset;

// * The context of the current run (see runContext.js), for its journal.
let runContext = null;

/**
 * The journal of the decisions of the layout in the current run, as plain
 * data without DOM elements: { isComplete, records }. It is complete when
 * the layout is finished. Returns null before a run has started.
 *
 * The same journal, as a live object, is HTML2PDF4DOC.journal.
 */
export function getJournal() {
  return runContext ? runContext.journal.toJSON() : null;
}

// * The journal of the current run as a live object, for example to look at
// * in DevTools (see getJournal).
export let journal = null;

/**
 * The layout issues of the current run: the cases where the layout is worse
 * than planned, such as content that goes past the bottom of a page (see
 * journal/layoutIssues.js). Each issue is also sent as the
 * html2pdf4doc:layout-issue event on the document when the layout is
 * finished. Returns null before a run has started.
 *
 * @returns {Object[]|null} the issues: { kind, message, page, element, tag,
 *   elementId, elementTestId, difference, scale }
 */
export function getLayoutIssues() {
  return runContext ? runContext.layoutIssues.list() : null;
}

/**
 * The time of each stage of the current run, in milliseconds, in the order
 * the stages started: { waitForDocument, waitForLoad, renderReady, layout,
 * preprocess, paper, pages, preview, toc, validator }. A stage is there once
 * it has ended. Returns null before a run has started.
 * In debug mode, the same times are also printed to the console when the
 * layout is finished ("[HTML2PDF4DOC] Stage times: ...").
 */
export function getStageTimes() {
  return runContext ? runContext.stageTimes.toJSON() : null;
}

const onRunContext = (context) => {
  runContext = context;
  journal = context.journal;
};

// Holds startup params from the HTML2PDF4DOC's <script src="..."> declaration.
let scriptDatasetParams = {};
let isManualInit = false;

if (!dataset) {
  console.warn(
    `[HTML2PDF4DOC] ⛔ Unable to read parameters from the current <script> tag. ` +
    `Please include the library as a classic <script> (without type="module" and without dynamic injection). ` +
    `Use data-* attributes to pass configuration if needed.`
  );
} else {
  scriptDatasetParams = { ...dataset };
  isManualInit = dataset.init === "manual";
  isManualInit && console.info(`HTML2PDF4DOC in manual initialization mode`);
  !isManualInit && new App(scriptDatasetParams, { onRunContext }).render();
}

export function init(params = {}) {
  if (!isManualInit) {
    return;
  }

  const app = new App({
    ...scriptDatasetParams,
    // Programmatic params can override the params provided via <script src... data...>
    ...params,
  }, { onRunContext });
  return app.render();
}
