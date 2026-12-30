import { expect } from 'chai';
import { describePages, groupIssues, printIssueGroups } from '../../../src/journal/issueGroups.js';
import { ISSUE_GROUP } from '../../../src/journal/layoutIssues.js';

// * The issues for the user by their groups, for the status panel and the
// * console (see issueGroups.js).
// * The message of a resource that could not be loaded and has no address.
const ERROR_MESSAGE = 'IMG could not be loaded. The page is laid out without it.'
  + ' If the result on the page is not good enough, check that the resource can be reached and reload the page.';

describe('issueGroups', () => {
  it('puts the groups in their order, and tells one message once with all its pages', () => {
    const groups = groupIssues({
      layoutIssues: [
        { group: ISSUE_GROUP.layoutNotes, message: 'reduced', page: 4 },
        { group: ISSUE_GROUP.layoutProblems, message: 'overflow', page: 9 },
        { group: ISSUE_GROUP.layoutProblems, message: 'overflow', page: 3 },
        { group: ISSUE_GROUP.layoutProblems, message: 'overflow', page: 3 },
      ],
      resourceIssues: [{ status: 'error', tag: 'IMG', element: null }],
    });
    expect(groups).to.deep.equal([
      { group: ISSUE_GROUP.layoutProblems, title: 'Layout problems', items: [{ message: 'overflow', pages: [3, 9] }] },
      { group: ISSUE_GROUP.resources, title: 'Resources', items: [{ message: ERROR_MESSAGE, pages: [] }] },
      { group: ISSUE_GROUP.layoutNotes, title: 'Layout notes', items: [{ message: 'reduced', pages: [4] }] },
    ]);
  });

  it('tells a resource issue with the page of its element and with advice for its status', () => {
    const element = { currentSrc: '', getAttribute: name => (name === 'src' ? 'scheme.png' : null) };
    const groups = groupIssues({
      resourceIssues: [
        { status: 'timeout', tag: 'IMG', element, page: 5 },
        { status: 'timeout', tag: 'IMG', element, page: 2 },
      ],
    });
    expect(groups).to.deep.equal([
      {
        group: ISSUE_GROUP.resources,
        title: 'Resources',
        items: [{
          message: 'IMG did not load in time: scheme.png. The page is laid out without it.'
            + ' If the result on the page is not good enough, reload the page or check that the resource can be reached.'
            + ' You can also set a longer wait with data-resource-timeout.',
          pages: [2, 5],
        }],
      },
    ]);
  });

  it('names the pages before the message', () => {
    expect([describePages([]), describePages([2]), describePages([2, 7])]).to.deep.equal(['', 'Page 2: ', 'Pages 2, 7: ']);
  });

  it('writes the issues to the console as one collapsed group, and nothing without issues', () => {
    const calls = [];
    const saved = {
      groupCollapsed: console.groupCollapsed, info: console.info, warn: console.warn, groupEnd: console.groupEnd,
    };
    console.groupCollapsed = line => calls.push(['group', line]);
    console.info = line => calls.push(['info', line]);
    console.warn = line => calls.push(['warn', line]);
    console.groupEnd = () => calls.push(['end']);
    try {
      printIssueGroups([], 0);
      printIssueGroups(groupIssues({
        layoutIssues: [{ group: ISSUE_GROUP.layoutProblems, message: 'overflow', page: 3 }],
      }), 1);
    } finally {
      Object.assign(console, saved);
    }
    expect(calls).to.deep.equal([
      ['group', '[HTML2PDF4DOC] 1 layout issue'],
      ['warn', '[HTML2PDF4DOC] Layout problems: Page 3: overflow'],
      ['end'],
    ]);
  });

  it('writes a layout note with console.info, so that only real issues are warnings', () => {
    const calls = [];
    const saved = {
      groupCollapsed: console.groupCollapsed, info: console.info, warn: console.warn, groupEnd: console.groupEnd,
    };
    console.groupCollapsed = () => {};
    console.info = line => calls.push(['info', line]);
    console.warn = line => calls.push(['warn', line]);
    console.groupEnd = () => {};
    try {
      printIssueGroups(groupIssues({
        layoutIssues: [
          { group: ISSUE_GROUP.layoutNotes, message: 'reduced', page: 4 },
          { group: ISSUE_GROUP.notSupportedYet, message: 'simpler', page: 2 },
        ],
      }), 2);
    } finally {
      Object.assign(console, saved);
    }
    expect(calls).to.deep.equal([
      ['warn', '[HTML2PDF4DOC] Not supported yet: Page 2: simpler'],
      ['info', '[HTML2PDF4DOC] Layout notes: Page 4: reduced'],
    ]);
  });
});
