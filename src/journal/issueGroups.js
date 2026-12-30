import { ISSUE_GROUP } from './layoutIssues.js';

// The issues for the user, put into groups: the layout issues (see
// layoutIssues.js) and the resource issues (see preprocess.js). The status
// panel shows these groups (see statusPanel.js), and the console gets the
// same list once at the end (see printIssueGroups), so that the issues can
// be found when the panel is closed or turned off.
//
// The groups go from the most serious to the least (see ISSUE_GROUP). In a
// group, the same message on several pages is told once, with all its
// pages: a link to each page leads to its place (see getPageAnchorId in
// preview.js), so the order of the pages in the list does not matter.

export const ISSUE_GROUP_ORDER = Object.freeze([
  ISSUE_GROUP.layoutProblems,
  ISSUE_GROUP.resources,
  ISSUE_GROUP.notSupportedYet,
  ISSUE_GROUP.layoutNotes,
]);

export const ISSUE_GROUP_TITLE = Object.freeze({
  [ISSUE_GROUP.layoutProblems]: 'Layout problems',
  [ISSUE_GROUP.resources]: 'Resources',
  [ISSUE_GROUP.notSupportedYet]: 'Not supported yet',
  [ISSUE_GROUP.layoutNotes]: 'Layout notes',
});

/**
 * Puts the issues into their groups.
 *
 * @param {Object} params
 * @param {Object[]} [params.layoutIssues] - see layoutIssues.js
 * @param {Object[]} [params.resourceIssues] - see preprocess.js
 * @returns {{ group: string, title: string, items: { message: string, pages: number[] }[] }[]}
 *   the groups that have issues, in their order; the pages of an item in
 *   ascending order, none for an issue without a page
 */
export function groupIssues({ layoutIssues = [], resourceIssues = [] }) {
  const groups = new Map(ISSUE_GROUP_ORDER.map(group => [group, new Map()]));
  const add = (group, message, page) => {
    const items = groups.get(group) || groups.get(ISSUE_GROUP.layoutProblems);
    const item = items.get(message) || { message, pages: [] };
    items.set(message, item);
    if (page != null && !item.pages.includes(page)) item.pages.push(page);
  };
  resourceIssues.forEach(issue => add(ISSUE_GROUP.resources, describeResourceIssue(issue), issue.page));
  layoutIssues.forEach(issue => add(issue.group, issue.message, issue.page));
  return ISSUE_GROUP_ORDER
    .filter(group => groups.get(group).size)
    .map(group => ({
      group,
      title: ISSUE_GROUP_TITLE[group],
      items: [...groups.get(group).values()].map(item => ({
        message: item.message,
        pages: [...item.pages].sort((a, b) => a - b),
      })),
    }));
}

/**
 * Writes the groups to the console as one collapsed group, in every mode.
 * Nothing is written when there are no issues.
 *
 * A layout note says that the result is fine, so it goes out with console.info.
 * The other groups are warnings: a tool that stops on a warning must not stop
 * on a note.
 *
 * @param {Object[]} groups - see groupIssues
 * @param {number} count - the number of the issues
 */
export function printIssueGroups(groups, count) {
  if (!count) return;
  console.groupCollapsed(`[HTML2PDF4DOC] ${count} layout ${count === 1 ? 'issue' : 'issues'}`);
  groups.forEach(({ group, title, items }) => {
    // * Each line starts with the name of the library too: a tool that reads
    // * the console through Selenium gets the lines without their group.
    const method = group === ISSUE_GROUP.layoutNotes ? 'info' : 'warn';
    items.forEach(({ message, pages }) => console[method](`[HTML2PDF4DOC] ${title}: ${describePages(pages)}${message}`));
  });
  console.groupEnd();
}

/**
 * "Page 3: " or "Pages 3, 5: ", or nothing for an issue without a page.
 *
 * @param {number[]} pages
 * @returns {string}
 */
export function describePages(pages) {
  if (!pages.length) return '';
  return `${pages.length === 1 ? 'Page' : 'Pages'} ${pages.join(', ')}: `;
}

// * The page is laid out without the resource (see preprocess.js,
// * _fixBoxesOfLateResources), and the message tells the user what may help
// * when the result on the page is not good enough. A longer wait helps only
// * a resource that did not come in time: one that failed to load does not
// * come with a longer wait.
function describeResourceIssue({ status, tag, element, font }) {
  const source = font ? ''
    : element?.currentSrc || element?.getAttribute?.('src')
      || element?.getAttribute?.('href') || element?.getAttribute?.('data') || '';
  const name = font ? `The font ${font}` : (tag || 'A resource');
  const what = status === 'timeout' ? 'did not load in time' : 'could not be loaded';
  const advice = status === 'timeout'
    ? 'If the result on the page is not good enough, reload the page or check that the resource can be reached. You can also set a longer wait with data-resource-timeout.'
    : 'If the result on the page is not good enough, check that the resource can be reached and reload the page.';
  return `${name} ${what}${source ? `: ${source}` : ''}. The page is laid out without it. ${advice}`;
}
