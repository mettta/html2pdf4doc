import { expect } from 'chai';
import { describePages, groupIssues, printIssueGroups } from '../../../src/journal/issueGroups.js';
import { ISSUE_GROUP } from '../../../src/journal/layoutIssues.js';

// * The issues for the user by their groups, for the status panel and the
// * console (see issueGroups.js).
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
      { group: ISSUE_GROUP.resources, title: 'Resources', items: [{ message: 'IMG could not be loaded', pages: [] }] },
      { group: ISSUE_GROUP.layoutNotes, title: 'Layout notes', items: [{ message: 'reduced', pages: [4] }] },
    ]);
  });

  it('names the pages before the message', () => {
    expect([describePages([]), describePages([2]), describePages([2, 7])]).to.deep.equal(['', 'Page 2: ', 'Pages 2, 7: ']);
  });

  it('writes the issues to the console as one collapsed group, and nothing without issues', () => {
    const calls = [];
    const saved = { groupCollapsed: console.groupCollapsed, warn: console.warn, groupEnd: console.groupEnd };
    console.groupCollapsed = line => calls.push(['group', line]);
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
});
