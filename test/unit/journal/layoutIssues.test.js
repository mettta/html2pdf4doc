import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import LayoutIssues, { LAYOUT_ISSUE, LAYOUT_ISSUE_EVENT } from '../../../src/journal/layoutIssues.js';

// * Every issue is written to the console with console.warn; the tests keep
// * the console quiet.
function withSilentConsole(run) {
  const warn = console.warn;
  console.warn = () => {};
  try {
    return run();
  } finally {
    console.warn = warn;
  }
}

function setup() {
  const { window } = new JSDOM('<div id="table" data-testid="table-under-test"></div>');
  // * LayoutIssues creates CustomEvent of the page; jsdom has its own.
  global.CustomEvent = window.CustomEvent;
  const document = window.document;
  const events = [];
  document.addEventListener(LAYOUT_ISSUE_EVENT, event => events.push(event.detail));
  return { document, events, layoutIssues: new LayoutIssues({ document }) };
}

describe('LayoutIssues', () => {
  afterEach(() => {
    delete global.CustomEvent;
  });

  it('sends no event before the layout is finished', () => {
    const { events, layoutIssues } = setup();
    withSilentConsole(() => layoutIssues.report({ kind: LAYOUT_ISSUE.pageOverflow, message: 'm', page: 2 }));
    expect(events).to.deep.equal([]);
    expect(layoutIssues.list().map(issue => issue.kind)).to.deep.equal([LAYOUT_ISSUE.pageOverflow]);
  });

  it('finds the page of an issue from its element, and keeps a known page', () => {
    const { document, events, layoutIssues } = setup();
    const table = document.getElementById('table');
    withSilentConsole(() => {
      layoutIssues.report({ kind: LAYOUT_ISSUE.tablePartReducedForSignpost, message: 'm', element: table, difference: 20, scale: 0.9 });
      layoutIssues.report({ kind: LAYOUT_ISSUE.pageOverflow, message: 'm', page: 5 });
    });
    layoutIssues.send(element => (element === table ? 3 : null));
    expect(events.map(({ kind, page, tag, difference, scale }) => ({ kind, page, tag, difference, scale }))).to.deep.equal([
      { kind: LAYOUT_ISSUE.tablePartReducedForSignpost, page: 3, tag: 'DIV', difference: 20, scale: 0.9 },
      { kind: LAYOUT_ISSUE.pageOverflow, page: 5, tag: null, difference: null, scale: null },
    ]);
    expect(layoutIssues.list().map(issue => issue.page)).to.deep.equal([3, 5]);
  });

  it('tells the element by its id and data-testid as plain text', () => {
    const { document, layoutIssues } = setup();
    const table = document.getElementById('table');
    withSilentConsole(() => {
      layoutIssues.report({ kind: LAYOUT_ISSUE.bottomSignpostDoesNotFit, message: 'm', element: table });
      layoutIssues.report({ kind: LAYOUT_ISSUE.pageOverflow, message: 'm', page: 1 });
    });
    expect(layoutIssues.list().map(({ elementId, elementTestId }) => ({ elementId, elementTestId }))).to.deep.equal([
      { elementId: 'table', elementTestId: 'table-under-test' },
      { elementId: null, elementTestId: null },
    ]);
  });

  it('gives copies, so a listener cannot change the list', () => {
    const { events, layoutIssues } = setup();
    withSilentConsole(() => layoutIssues.report({ kind: LAYOUT_ISSUE.pageOverflow, message: 'm', page: 1 }));
    layoutIssues.send(() => null);
    events[0].page = 7;
    layoutIssues.list()[0].page = 8;
    expect(layoutIssues.list()[0].page).to.equal(1);
  });
});
