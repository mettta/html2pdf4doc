import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import Progress, { PROGRESS_EVENT } from '../../src/progress.js';

// * A step waits for the next pause, and the last steps of a stage have no
// * pause after them. The end of a stage is sent at once, so that the
// * progress tells that the stage is done (see progress.js).
function setup() {
  const { window } = new JSDOM('');
  // * Progress creates CustomEvent of the page; jsdom has its own.
  global.CustomEvent = window.CustomEvent;
  const document = window.document;
  const events = [];
  document.addEventListener(PROGRESS_EVENT, event => events.push(event.detail));
  const lines = [];
  const info = console.info;
  console.info = line => lines.push(line);
  // * A long interval: no step is sent by a pause in these tests.
  const progress = new Progress({ document, pauseInterval: 1e9 });
  return { events, lines, progress, restore: () => { console.info = info; } };
}

describe('Progress', () => {
  let restore;
  afterEach(() => {
    restore?.();
    delete global.CustomEvent;
  });

  it('sends the end of the layout at once, with 100% and the number of pages', () => {
    const run = setup();
    restore = run.restore;
    run.progress.startLayout({ contentHeight: 1000, pageHeight: 100 });
    run.progress.pageRegistered({ page: 1, pageBottom: 100 });
    expect(run.progress.pauseIfDue()).to.equal(null);
    expect(run.events).to.deep.equal([]);
    run.progress.layoutEnded({ pageCount: 10 });
    expect(run.events).to.deep.equal([{ stage: 'layout', percent: 100, page: 10 }]);
    expect(run.lines).to.deep.equal(['[HTML2PDF4DOC] Progress: layout 100% (page 10)']);
  });

  it('sends the last page of the preview at once, also to the console', () => {
    const run = setup();
    restore = run.restore;
    run.progress.startLayout({ contentHeight: 300, pageHeight: 100 });
    run.progress.layoutEnded({ pageCount: 3 });
    run.progress.pageBuilt({ page: 3, pageCount: 3 });
    run.progress.previewEnded();
    expect(run.events.at(-1)).to.deep.equal({ stage: 'preview', page: 3, pageCount: 3 });
    // * The two ends come right one after the other, closer than the least
    // * time between two lines in the console, and both are written.
    expect(run.lines).to.deep.equal([
      '[HTML2PDF4DOC] Progress: layout 100% (page 3)',
      '[HTML2PDF4DOC] Progress: preview 3 of 3',
    ]);
  });

  it('does not send a step twice', () => {
    const run = setup();
    restore = run.restore;
    run.progress.pageBuilt({ page: 3, pageCount: 3 });
    run.progress.previewEnded();
    run.progress.previewEnded();
    expect(run.events).to.have.length(1);
  });
});
