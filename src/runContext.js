import DecisionJournal from './journal/decisionJournal.js';
import LayoutIssues from './journal/layoutIssues.js';
import Progress from './progress.js';
import StageTimes from './journal/stageTimes.js';

// The context of one run of the library: one object that holds what the
// parts of the layout share, so that a class gets it once, in its
// constructor, instead of getting each of these objects from the class that
// created it.
//
// It holds:
// - config, DOM, selector: known from the start;
// - node, layout, paper, pages: the stages of the run, added when they are
//   created (see App.render);
// - markers: the marks the layout keeps for elements, outside the DOM
//   (created by Node, see docs/MARKERS.md);
// - journal: the decisions, warnings and errors of the layout
//   (see journal/decisionJournal.js);
// - layoutIssues: the cases where the layout is worse than planned, sent to
//   the user as events (see journal/layoutIssues.js);
// - progress: the progress of the layout, sent to the user while the layout
//   runs (see progress.js);
// - stageTimes: the time of each stage of the run (see
//   journal/stageTimes.js).
//
// TODO: the classes still get the stages through their own parameters too;
// they move to the context one by one. A cache of measurements (styles,
// geometry) is to be added here as well.

export default class RunContext {
  constructor({ config, DOM, selector, stageTimes = new StageTimes() }) {
    this.config = config;
    this.DOM = DOM;
    this.selector = selector;

    this.node = null;
    this.layout = null;
    this.paper = null;
    this.pages = null;
    this.markers = null;

    this.journal = new DecisionJournal({
      printToConsole: Boolean(config.debugMode && config.debugConfig?.journal?._),
    });
    this.layoutIssues = new LayoutIssues({
      document: DOM.document,
      journal: this.journal,
      printToConsole: Boolean(config.debugMode),
    });
    this.progress = new Progress({ document: DOM.document });
    this.stageTimes = stageTimes;
  }
}
