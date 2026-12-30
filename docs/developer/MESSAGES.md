# Messages of the library: what is told, to whom, and where

The library tells about its work in four places. Each kind of message has
its own place, so that a person reading the page and a program calling
the library each get what they need, and the console of the browser is
not filled with lines nobody asked for.

## The four places

1. The journal of decisions (`src/journal/decisionJournal.js`): every
   decision of the layout, with its warnings and errors. It is always
   written, in every mode, as the history of the run. A program reads it
   with `HTML2PDF4DOC.getJournal()`. It keeps details that are not for the
   user, such as the row of a table and the values the decision was made
   with.
2. The issues for the user: the layout issues (`src/journal/layoutIssues.js`)
   and the resource issues (`src/preprocess/preprocess.js`). These are the
   cases where the result is worse than planned, or where a resource of the
   page did not load. They are always given: as events on `document`
   (`html2pdf4doc:layout-issue`, `html2pdf4doc:resource-issue`), in the
   list of `HTML2PDF4DOC.getLayoutIssues()`, in the status panel
   (`src/statusPanel.js`) and in the console at the end, by their groups
   and with the numbers of the pages (`src/journal/issueGroups.js`, see
   `docs/LAYOUT_ISSUES.md`).
3. The status panel: what a person sees on the page. It shows the
   progress while the library works, then the number of pages, the time
   and the issues. Where it is shown is set with `data-status-panel`:
   `popup` (the default), a CSS selector of an element of the page, or
   `none`. Its look lives in a shadow root, so that the styles of
   the page do not change it by chance. A page styles it on purpose with
   CSS variables and with `::part()`: the names are in the README, "Status
   panel", and the reasons in the notes at the top of `src/statusPanel.js`.
4. The console of the browser, for the author of the page and for the
   developer of the library (see below).

## The console

The issues reach the console in two ways, for two readers:

- In every mode, once at the end: one collapsed group,
  `[HTML2PDF4DOC] 5 layout issues`, with the same list as the status panel,
  by groups and with the pages. It is for the author of the page: the panel
  can be closed, and then it is not shown again, or it can be turned off
  with `data-status-panel="none"`. Nothing is written when there are no
  issues. A layout note says that the result is fine, so its line goes out
  with `console.info`; the lines of the other groups go out with
  `console.warn`. A tool that stops on a warning, such as a printer in a
  strict mode, then stops only on a real issue.
- In debug mode (`data-debug-mode`), also each issue when it is found, with
  its element, as a layout issue (`console.warn` in `report` of
  `src/journal/layoutIssues.js`) or as a resource issue (`preprocess.js`).
  It is for a developer who follows the work of the library by eye in the
  developer tools of the browser: the issue stands in its place among the
  logs of the modules, in the order of the events, and its element can be
  opened in the DOM from the console. This list is raw: a problem found
  twice is written twice, and the cause of an overflow is written before
  the overflow is found. The journal of decisions has the same records as
  data.

Out of debug mode no issue is written when it is found, so the console has
no line for each issue, and the order and the repeats are left to the
journal.

What else goes to the console in every mode:

- the version, the configuration, the number of pages and the total time
  (`console.info`). The tests check these lines (`verify_logs` in
  `test/end2end/helpers/helper.py`);
- the progress, not more often than once a second
  (`[HTML2PDF4DOC] Progress: ...`). A program that prints through a
  browser reads these lines while the layout runs;
- a mistake in the configuration: an option with a wrong value or an old
  name, or an element for the status panel that is not found. Such a
  message has no other place: it is about the setup, and the panel may be
  missing because of it;
- an error that stops the library.

What goes to the console only in other modes:

- `data-console-assert`: the checks of the layout fail with
  `console.assert` (the validator, the checks of the split). The tests use
  it. The line "Assertions enabled" says that this mode is on;
- `data-debug-mode` with the flags of `src/debugConfig.js`: the logs of the
  modules, for the developer of the library. They are not messages for the
  user.

## Open questions

- The configuration is written to the console in every mode, and the line
  "Assertions enabled" whenever `data-console-assert` is on. They are for
  the author and the tests, and could go to debug mode only; the tests that
  count the lines of the console would change with them.
- Which mode is which: debug mode, the assertions and the marks on the
  elements (`data-markup-debug-mode`) are separate options today, and a
  test page usually turns all three on.
